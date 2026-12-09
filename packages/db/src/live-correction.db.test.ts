import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ENGINE_VERSION, runDraw } from '@bagantkd/draw-engine';
import { runIntake } from '@bagantkd/intake';
import type { RuleSet } from '@bagantkd/rules';
import { parseDrawSeed } from '@bagantkd/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDrawRun, executeDrawRun } from './draw-run-repository.js';
import { persistIntake } from './intake-repository.js';
import { correctEntryAndResnapshot, loadEffectiveAthletes } from './live-correction-repository.js';
import { persistRuleSet } from './rule-set-repository.js';
import { newArena, newTournament, TEST_NIK_KEYS } from './testing/seed.js';
import { testBackends, type TestDb } from './testing/test-db.js';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const ruleSet = JSON.parse(readFileSync(root('fixtures/rulesets/class_under.json'), 'utf-8')) as RuleSet;
const dirtyCsv = readFileSync(root('fixtures/intake/dirty-cases.csv'));

for (const backend of testBackends()) {
  describe(`warning-only data issues & live remix — ${backend.name}`, () => {
    let db: TestDb;
    let tournamentId: string;
    let officerId: string;
    let ruleSetId: string;
    let ruleSetFingerprint: string;

    beforeAll(async () => {
      db = await backend.open();
      const t = await newTournament(db);
      tournamentId = t.tournament;
      officerId = t.officer;
      await newArena(db, t.tournament, 'A');
      const persistedRs = await db.transaction((tx) =>
        persistRuleSet(tx, { tournamentId: t.tournament, actorId: t.officer, ruleSet }),
      );
      ruleSetId = persistedRs.ruleSetId;
      ruleSetFingerprint = persistedRs.fingerprint;
    });

    afterAll(async () => db.close());

    it('treats data issues as non-blocking warnings, includes imperfect entries in brackets, and remixes on live edit without reupload', async () => {
      const intake = runIntake({
        sourceName: 'dirty-cases.csv',
        bytes: dirtyCsv,
        ruleSet,
        treatDataIssuesAsWarning: true,
      });
      expect(intake.fatal).toBeNull();
      expect(intake.issues.filter((i) => i.severity === 'ERROR')).toHaveLength(0);
      expect(intake.issues.filter((i) => i.severity === 'WARNING').length).toBeGreaterThan(0);

      // REG003 had swapped height/weight (45.00 / 160.00) — now READY and carrying raw measurements.
      const reg003Snap = intake.snapshot?.entries.find((e) => e.externalRef === 'REG003');
      expect(reg003Snap?.eligibility).toBe('READY');
      expect(reg003Snap?.members[0]?.heightMm).toBe(450);
      expect(reg003Snap?.members[0]?.weightG).toBe(160000);

      const saved = await db.transaction((tx) =>
        persistIntake(tx, {
          tournamentId,
          ruleSetId,
          actorId: officerId,
          result: intake,
          nikKeys: TEST_NIK_KEYS,
          mode: 'INITIAL',
        }),
      );

      // Full draw run with bypassDataIssues succeeds as SAFE even with dirty data.
      const run1 = await db.transaction((tx) =>
        createDrawRun(tx, {
          tournamentId,
          ruleSetId,
          ruleSetSnapshot: ruleSet,
          ruleSetFingerprint,
          intakeSnapshotId: saved.snapshotId,
          intakeEntries: intake.snapshot?.entries ?? [],
          kind: 'CANDIDATE',
          seed: '20260827',
          scope: [],
          assumptions: null,
          requestedBy: officerId,
          bypassDataIssues: true,
        }),
      );
      const exec1 = await executeDrawRun(db, run1.drawRunId);
      expect(exec1.output?.status).toBe('SAFE');

      // Confirm REG003 was placed in a pool in the initial revision.
      const [reg003Entry] = await db.query<{ id: string }>(
        `select id from entry where tournament_id = $1 and external_ref = 'REG003'`,
        [tournamentId],
      );
      expect(reg003Entry).toBeDefined();
      const [placedBefore] = await db.query<{ count: string }>(
        `select count(*)::text as count from pool_member pm
         join draw_revision dr on dr.id = pm.revision_id
         where dr.draw_run_id = $1 and pm.entry_id = $2`,
        [run1.drawRunId, reg003Entry?.id],
      );
      expect(placedBefore?.count).toBe('1');

      // Live edit REG003's swapped height & weight directly (respecting athlete_registered_immutable).
      const corrected = await db.transaction((tx) =>
        correctEntryAndResnapshot(tx, {
          tournamentId,
          entryId: reg003Entry?.id ?? '',
          actorId: officerId,
          patch: {
            heightMm: 1600,
            weightG: 45000,
          },
        }),
      );
      expect(corrected.changed).toBe(true);
      expect(corrected.snapshotId).not.toBeNull();
      expect(corrected.snapshotId).not.toBe(saved.snapshotId);

      // Effective athlete reflects the corrected height & weight, and the swapped issue is gone.
      const [memberLink] = await db.query<{ athlete_id: string }>(
        `select athlete_id from entry_member where entry_id = $1`,
        [reg003Entry?.id],
      );
      const effective = (await loadEffectiveAthletes(db, [memberLink?.athlete_id ?? ''])).get(
        memberLink?.athlete_id ?? '',
      );
      expect(effective?.heightMm).toBe(1600);
      expect(effective?.weightG).toBe(45000);

      const openSwapIssues = await db.query<{ id: string }>(
        `select id from validation_issue
         where tournament_id = $1 and status = 'OPEN' and subject_id = $2 and code = 'HEIGHT_WEIGHT_LIKELY_SWAPPED'`,
        [tournamentId, reg003Entry?.id],
      );
      expect(openSwapIssues).toHaveLength(0);

      // Remix draw run on the new snapshot succeeds and places REG003 with the updated measurements.
      const remixedPlan = runDraw({
        engineVersion: ENGINE_VERSION,
        purpose: 'CANDIDATE',
        seed: parseDrawSeed('20260827'),
        ruleSet,
        entries: corrected.snapshotEntries,
        scope: [],
        assumptions: null,
        bypassDataIssues: true,
      });
      expect(remixedPlan.status).toBe('SAFE');

      const run2 = await db.transaction((tx) =>
        createDrawRun(tx, {
          tournamentId,
          ruleSetId,
          ruleSetSnapshot: ruleSet,
          ruleSetFingerprint,
          intakeSnapshotId: corrected.snapshotId as string,
          intakeEntries: corrected.snapshotEntries,
          kind: 'CANDIDATE',
          seed: '20260827',
          scope: [],
          assumptions: null,
          requestedBy: officerId,
          bypassDataIssues: true,
        }),
      );
      const exec2 = await executeDrawRun(db, run2.drawRunId);
      expect(exec2.output?.status).toBe('SAFE');
      expect(exec2.output?.fingerprints.input).not.toBe(exec1.output?.fingerprints.input);
    });
  });
}
