import { createDrawRun, type Db } from '@bagantkd/db';
import { matchesScheduleCategory, type SnapshotEntry } from '@bagantkd/intake';
import { ENGINE_VERSION, runDraw } from '@bagantkd/draw-engine';
import type { RuleSet } from '@bagantkd/rules';
import { categoryKeyDims, parseDrawSeed } from '@bagantkd/shared';
import { Body, Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';

import type { Actor } from '../auth/actor';
import { ActorGuard } from '../auth/actor.guard';
import { CurrentActor } from '../auth/current-actor.decorator';
import { TournamentScope } from '../auth/tournament-scope.decorator';
import { DB } from '../db/db.module';
import { ApiError } from '../errors/api-error';
import { JobQueue, JOB_QUEUE } from '../jobs/job-queue.module';
import { body, num, str } from '../validation';

interface ScheduleRowDb {
  readonly day_number: number;
  readonly date: string;
  readonly arena_code: string;
  readonly category_count: string;
}

interface SlotRowDb {
  readonly stream: string;
  readonly discipline: string;
  readonly gender: string;
  readonly age_division_code: string;
  readonly weight_class_or_format: string;
}

/**
 * `GET /tournaments/:id/schedule` and `POST /tournaments/:id/draw-runs/from-schedule`: the
 * committee's own arena/day schedule (uploaded via `POST /uploads/sps`, schedule_entry table), and
 * generating a draw scoped to exactly the categories one arena/day slot schedules.
 *
 * The scope is computed by a throwaway, unpersisted SIMULATION run (`runDraw` called directly, not
 * `createDrawRun` -- this discovery pass never becomes a draw_run row): its READY categories are
 * matched against the slot's schedule rows by (discipline, stream, gender, age division, weight
 * class/format) parsed straight out of each categoryKey, then that matched subset becomes the
 * scope of the real, persisted, queued draw run.
 */
@Controller('tournaments/:id')
@UseGuards(ActorGuard)
@TournamentScope('tournament', 'id')
export class ScheduleController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(JOB_QUEUE) private readonly jobs: JobQueue,
  ) {}

  @Get('schedule')
  async schedule(@Param('id') id: string): Promise<readonly Record<string, unknown>[]> {
    const rows = await this.db.query<ScheduleRowDb>(
      `select se.day_number, to_char(se.date::date, 'YYYY-MM-DD') as date, a.code as arena_code, count(*) as category_count
       from schedule_entry se join arena a on a.id = se.arena_id
       where se.tournament_id = $1
       group by se.day_number, se.date, a.code
       order by se.day_number, a.code`,
      [id],
    );
    return rows.map((r) => ({
      dayNumber: r.day_number,
      date: r.date,
      arenaCode: r.arena_code,
      categoryCount: Number(r.category_count),
    }));
  }

  @Post('draw-runs/from-schedule')
  async generateFromSchedule(
    @Param('id') id: string,
    @Body() raw: unknown,
    @CurrentActor() actor: Actor,
  ): Promise<{ drawRunId: string; status: 'QUEUED'; matchedCategoryCount: number }> {
    const b = body(raw);
    const dayNumber = num(b, 'dayNumber');
    const arenaCode = str(b, 'arenaCode');
    const seed = str(b, 'seed');
    if (b['redraw'] !== undefined && typeof b['redraw'] !== 'boolean')
      throw new ApiError('VALIDATION_ERROR', 'redraw must be a boolean');
    const redraw = b['redraw'] === true;
    if (redraw && actor.role === 'VIEWER')
      throw new ApiError('FORBIDDEN_COMMAND', 'Akun penonton tidak dapat mengundi ulang bagan.');
    const scheduleSlot = { dayNumber, arenaCode };

    const slotRows = await this.db.query<SlotRowDb>(
      `select se.stream, se.discipline, se.gender, se.age_division_code, se.weight_class_or_format
       from schedule_entry se join arena a on a.id = se.arena_id
       where se.tournament_id = $1 and se.day_number = $2 and a.code = $3`,
      [id, dayNumber, arenaCode],
    );
    if (slotRows.length === 0) {
      throw new ApiError('VALIDATION_ERROR', `no schedule rows for day ${dayNumber} arena ${arenaCode}`);
    }

    const [ruleSetRow] = await this.db.query<{ id: string; snapshot: RuleSet; fingerprint: string }>(
      `select id, snapshot, fingerprint from rule_set where tournament_id = $1 and status = 'ACTIVE' order by version desc limit 1`,
      [id],
    );
    if (!ruleSetRow?.snapshot)
      throw new ApiError('RULE_SET_NOT_READY', 'no ACTIVE rule set for this tournament');

    const [snapshotRow] = await this.db.query<{ id: string; content: { entries: SnapshotEntry[] } }>(
      `select id, content from intake_snapshot where tournament_id = $1 order by created_at desc limit 1`,
      [id],
    );
    if (!snapshotRow) throw new ApiError('VALIDATION_ERROR', 'no registration data for this tournament yet');

    const parsedSeed = parseDrawSeed(seed);

    const entries = snapshotRow.content.entries;
    const scheduledKeys = [
      ...new Set(entries.flatMap((entry) => (entry.categoryKey ? [entry.categoryKey] : []))),
    ]
      .filter((key) => {
        const dims = categoryKeyDims(key);
        return slotRows.some((row) =>
          matchesScheduleCategory(dims, row, ruleSetRow.snapshot.sourceVocabulary.format),
        );
      })
      .sort();
    const plan =
      scheduledKeys.length === 0
        ? null
        : runDraw({
            engineVersion: ENGINE_VERSION,
            purpose: 'SIMULATION',
            seed: parsedSeed,
            ruleSet: ruleSetRow.snapshot,
            entries,
            scope: scheduledKeys,
            assumptions: null,
            bypassDataIssues: true,
          });

    const scope = (plan?.categories ?? [])
      .filter((c) => c.readiness === 'READY')
      .map((c) => c.categoryKey)
      .sort();

    if (scope.length === 0) {
      // A friendly, specific reason when the whole slot is simply out of this system's current scope
      // (only SEMI_PRESTASI is imported/drawn here) rather than a genuine data problem -- an admin
      // reading this should immediately understand there is nothing to fix, not chase a phantom bug.
      const streams = [...new Set(slotRows.map((r) => r.stream))];
      const message =
        streams.length === 1 && streams[0] !== 'SEMI_PRESTASI'
          ? `Arena ${arenaCode} hari ke-${dayNumber} berisi kelas ${streams[0] === 'PRESTASI' ? 'Prestasi' : streams[0]}, bukan Semi Prestasi. Sistem ini baru mendukung Semi Prestasi, jadi tidak ada bagan yang dibuat untuk slot ini.`
          : `Tidak ada kategori yang memiliki peserta terdaftar untuk arena ${arenaCode} hari ke-${dayNumber}.`;
      throw new ApiError('VALIDATION_ERROR', message);
    }

    const result = await this.db.transaction(async (tx) => {
      // Serialize the lookup and insert so retries with the same seed reuse one run.
      await tx.query('select id from tournament where id = $1 for update', [id]);
      const [existing] = await tx.query<{ id: string }>(
        `select id from draw_run
         where tournament_id = $1 and intake_snapshot_id = $3 and rule_set_id = $4
           and kind = 'CANDIDATE' and scope @> $5::jsonb and scope <@ $5::jsonb
           and status in ('SAFE', 'QUEUED', 'RUNNING') and engine_version = $6
           and (params -> 'scheduleSlot' = $7::jsonb or (params -> 'scheduleSlot' is null and seed = $2))
           and (not $8::boolean or seed = $2)
         order by requested_at desc, id desc limit 1`,
        [
          id,
          seed,
          snapshotRow.id,
          ruleSetRow.id,
          JSON.stringify(scope),
          ENGINE_VERSION,
          JSON.stringify(scheduleSlot),
          redraw,
        ],
      );
      if (existing) return { drawRunId: existing.id, created: false };

      const { drawRunId } = await createDrawRun(tx, {
        tournamentId: id,
        ruleSetId: ruleSetRow.id,
        ruleSetSnapshot: ruleSetRow.snapshot,
        ruleSetFingerprint: ruleSetRow.fingerprint,
        intakeSnapshotId: snapshotRow.id,
        intakeEntries: entries,
        kind: 'CANDIDATE',
        seed,
        scope,
        assumptions: null,
        requestedBy: actor.userId,
        bypassDataIssues: true,
        scheduleSlot,
      });
      return { drawRunId, created: true };
    });
    if (result.created) await this.jobs.enqueueDrawRun(result.drawRunId);
    return { drawRunId: result.drawRunId, status: 'QUEUED', matchedCategoryCount: scope.length };
  }
}
