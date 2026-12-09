import type { CorrectableField, Gender } from '@bagantkd/domain';
import {
  KOLEKTIF_2026_COLUMNS,
  normalizeContingent,
  normalizeDivision,
  parseWeightClass,
  runIntake,
  type SnapshotEntry,
} from '@bagantkd/intake';
import type { RuleSet } from '@bagantkd/rules';
import { deterministicUuid, DomainError } from '@bagantkd/shared';

import { persistIntake, type SqlExecutor } from './intake-repository.js';

export const DEFAULT_CORRECTION_REASON = 'Data peserta diperbarui melalui halaman Peserta';

export interface EffectiveAthlete {
  readonly id: string;
  readonly fullName: string | null;
  readonly gender: Gender | null;
  readonly birthDate: string | null;
  readonly heightMm: number | null;
  readonly weightG: number | null;
  readonly beltCode: string | null;
  readonly sourceImportRowId: string | null;
  readonly registered: {
    readonly fullName: string | null;
    readonly gender: Gender | null;
    readonly birthDate: string | null;
    readonly heightMm: number | null;
    readonly weightG: number | null;
    readonly beltCode: string | null;
  };
  readonly correctedFields: ReadonlySet<CorrectableField>;
}

/**
 * Loads `athlete` rows overlaid with their latest append-only `measurement_correction` records
 * (respecting `athlete_registered_immutable` so original registered values stay recoverable while
 * every UI view, draw snapshot, command evaluation, and export sees the latest corrected values).
 */
export async function loadEffectiveAthletes(
  tx: SqlExecutor,
  athleteIds: readonly string[],
): Promise<Map<string, EffectiveAthlete>> {
  if (athleteIds.length === 0) return new Map();
  const rows = await tx.query<{
    id: string;
    full_name: string | null;
    gender: Gender | null;
    birth_date: string | null;
    registered_height_mm: number | null;
    registered_weight_g: number | null;
    registered_belt_code: string | null;
    source_import_row_id: string | null;
  }>(
    `select id, full_name, gender, to_char(birth_date, 'YYYY-MM-DD') as birth_date,
            registered_height_mm, registered_weight_g, registered_belt_code, source_import_row_id
     from athlete where id = any($1::uuid[])`,
    [athleteIds],
  );
  const corrections = await tx.query<{
    athlete_id: string;
    field: CorrectableField;
    corrected_value: string;
  }>(
    `select athlete_id, field, corrected_value
     from measurement_correction
     where athlete_id = any($1::uuid[])
     order by created_at asc, id asc`,
    [athleteIds],
  );

  const byAthlete = new Map<
    string,
    {
      fullName: string | null;
      gender: Gender | null;
      birthDate: string | null;
      heightMm: number | null;
      weightG: number | null;
      beltCode: string | null;
      sourceImportRowId: string | null;
      registered: EffectiveAthlete['registered'];
      correctedFields: Set<CorrectableField>;
    }
  >();

  for (const r of rows) {
    const registered = {
      fullName: r.full_name,
      gender: r.gender,
      birthDate: r.birth_date,
      heightMm: r.registered_height_mm,
      weightG: r.registered_weight_g,
      beltCode: r.registered_belt_code,
    };
    byAthlete.set(r.id, {
      ...registered,
      sourceImportRowId: r.source_import_row_id,
      registered,
      correctedFields: new Set(),
    });
  }

  for (const c of corrections) {
    const cur = byAthlete.get(c.athlete_id);
    if (!cur) continue;
    const v = c.corrected_value.trim();
    cur.correctedFields.add(c.field);
    if (c.field === 'FULL_NAME') cur.fullName = v || null;
    else if (c.field === 'GENDER') cur.gender = v === 'MALE' || v === 'FEMALE' ? v : null;
    else if (c.field === 'BIRTH_DATE') cur.birthDate = v || null;
    else if (c.field === 'BELT') cur.beltCode = v || null;
    else if (c.field === 'HEIGHT') {
      const n = Number(v);
      cur.heightMm = v !== '' && Number.isFinite(n) ? Math.round(n) : null;
    } else if (c.field === 'WEIGHT') {
      const n = Number(v);
      cur.weightG = v !== '' && Number.isFinite(n) ? Math.round(n) : null;
    }
  }

  return new Map([...byAthlete.entries()].map(([id, val]) => [id, { id, ...val }]));
}

export interface EntryCorrectionPatch {
  readonly fullName?: string | null;
  readonly gender?: Gender | null;
  readonly birthDate?: string | null;
  readonly heightMm?: number | null;
  readonly weightG?: number | null;
  readonly beltCode?: string | null;
  readonly contingent?: string | null;
  readonly declaredAgeDivision?: string | null;
  readonly declaredClass?: string | null;
}

export interface CorrectEntryAndResnapshotResult {
  readonly changed: boolean;
  readonly snapshotId: string | null;
  readonly snapshotEntries: readonly SnapshotEntry[];
  readonly ruleSetId: string | null;
  readonly ruleSet: RuleSet | null;
  readonly ruleSetFingerprint: string | null;
}

function csvEscape(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function genderLabelForRuleSet(gender: Gender, rs: RuleSet): string {
  const found = Object.entries(rs.sourceVocabulary.gender).find(([, g]) => g === gender);
  return found ? found[0] : gender === 'MALE' ? 'Laki-laki' : 'Perempuan';
}

function divisionLabelForRuleSet(divisionCode: string, rs: RuleSet): string {
  const found = Object.entries(rs.sourceVocabulary.divisi).find(([, code]) => code === divisionCode);
  return found ? found[0] : divisionCode;
}

function classificationLabelForRuleSet(stream: string, discipline: string, rs: RuleSet): string {
  const found = Object.entries(rs.sourceVocabulary.klasifikasi).find(
    ([, v]) => v.stream === stream && v.discipline === discipline,
  );
  return found ? found[0] : `${discipline} ${stream.replace(/_/g, ' ')}`;
}

function beltSourceLabelForRuleSet(beltCode: string, rs: RuleSet): string {
  const found = rs.belts.find((b) => b.code === beltCode);
  return found?.sourceLabels[0] ?? beltCode;
}

/**
 * Applies a live participant data edit without modifying immutable `athlete` columns:
 * 1. Appends `measurement_correction` rows for any changed athlete fields.
 * 2. Updates mutable `entry` fields (`declared_age_division`, `declared_class`, `contingent_id`).
 * 3. Reconstructs the tournament's registration CSV from its original `import_row`s overlaid with
 *    all current live values, runs `runIntake(..., { treatDataIssuesAsWarning: true })`, resolves
 *    prior open `validation_issue` rows, persists a fresh `intake_snapshot` + live-linked warning
 *    issues, and updates live `entry.eligibility_status`.
 */
export async function correctEntryAndResnapshot(
  tx: SqlExecutor,
  args: {
    readonly tournamentId: string;
    readonly entryId: string;
    readonly actorId: string;
    readonly patch: EntryCorrectionPatch;
    readonly reason?: string | null;
  },
): Promise<CorrectEntryAndResnapshotResult> {
  const { tournamentId, entryId, actorId, patch } = args;
  const reason =
    args.reason && args.reason.trim().length >= 15 ? args.reason.trim() : DEFAULT_CORRECTION_REASON;

  const [entryRow] = await tx.query<{
    id: string;
    declared_format: string;
    declared_age_division: string;
    declared_class: string | null;
    contingent_id: string;
  }>(
    `select id, declared_format, declared_age_division, declared_class, contingent_id
     from entry where id = $1 and tournament_id = $2`,
    [entryId, tournamentId],
  );
  if (!entryRow) throw new DomainError('ENTRY_NOT_FOUND', { entryId });
  if (entryRow.declared_format !== 'INDIVIDUAL') {
    throw new DomainError(
      'ENTRY_FORMAT_NOT_EDITABLE',
      { format: entryRow.declared_format },
      'only an INDIVIDUAL entry can be corrected here (a Pair/Team entry has multiple athletes)',
    );
  }

  const [member] = await tx.query<{ athlete_id: string }>(
    `select athlete_id from entry_member where entry_id = $1 order by position limit 1`,
    [entryId],
  );
  if (!member) throw new DomainError('ENTRY_MEMBER_MISSING', { entryId });

  const currentAthlete = (await loadEffectiveAthletes(tx, [member.athlete_id])).get(member.athlete_id);
  if (!currentAthlete) throw new DomainError('ATHLETE_NOT_FOUND', { athleteId: member.athlete_id });

  const [currentCont] = await tx.query<{ name: string }>(`select name from contingent where id = $1`, [
    entryRow.contingent_id,
  ]);

  let changed = false;
  const recordCorrection = async (
    field: CorrectableField,
    prevVal: string | number | null,
    nextVal: string | number | null | undefined,
  ) => {
    if (nextVal === undefined || nextVal === null) return;
    const prevStr = prevVal === null ? null : String(prevVal);
    const nextStr = String(nextVal);
    if (prevStr === nextStr) return;
    await tx.query(
      `insert into measurement_correction (athlete_id, field, original_value, corrected_value, reason, actor_id)
       values ($1, $2, $3, $4, $5, $6)`,
      [member.athlete_id, field, prevStr, nextStr, reason, actorId],
    );
    changed = true;
  };

  await recordCorrection('FULL_NAME', currentAthlete.fullName, patch.fullName);
  await recordCorrection('GENDER', currentAthlete.gender, patch.gender);
  await recordCorrection('BIRTH_DATE', currentAthlete.birthDate, patch.birthDate);
  await recordCorrection('HEIGHT', currentAthlete.heightMm, patch.heightMm);
  await recordCorrection('WEIGHT', currentAthlete.weightG, patch.weightG);
  await recordCorrection('BELT', currentAthlete.beltCode, patch.beltCode);

  const nextDiv = patch.declaredAgeDivision ?? null;
  const nextCls = patch.declaredClass ?? null;
  if (
    (nextDiv !== null && nextDiv !== entryRow.declared_age_division) ||
    (nextCls !== null && nextCls !== entryRow.declared_class)
  ) {
    await tx.query(
      `update entry set
         declared_age_division = coalesce($1, declared_age_division),
         declared_class = coalesce($2, declared_class),
         category_id = null
       where id = $3`,
      [nextDiv, nextCls, entryId],
    );
    changed = true;
  }

  if (patch.contingent !== undefined && patch.contingent !== null && patch.contingent !== currentCont?.name) {
    const detId = deterministicUuid('bagantkd/contingent', `${tournamentId}|${patch.contingent}`);
    const [c] = await tx.query<{ id: string }>(
      `insert into contingent (id, tournament_id, name) values ($1, $2, $3)
       on conflict (tournament_id, name) do update set name = excluded.name
       returning id`,
      [detId, tournamentId, patch.contingent],
    );
    if (c) {
      await tx.query(`update entry set contingent_id = $1 where id = $2`, [c.id, entryId]);
      changed = true;
    }
  }

  const [ruleSetRow] = await tx.query<{ id: string; snapshot: RuleSet; fingerprint: string }>(
    `select id, snapshot, fingerprint from rule_set
     where tournament_id = $1 and status = 'ACTIVE' order by version desc limit 1`,
    [tournamentId],
  );
  if (!ruleSetRow?.snapshot) {
    return {
      changed,
      snapshotId: null,
      snapshotEntries: [],
      ruleSetId: null,
      ruleSet: null,
      ruleSetFingerprint: null,
    };
  }
  const rs = ruleSetRow.snapshot;

  // Rebuild registration CSV from the tournament's initial committed import_batch + all live edits.
  const [initialBatch] = await tx.query<{ id: string }>(
    `select id from import_batch where tournament_id = $1 and status = 'COMMITTED' order by created_at asc limit 1`,
    [tournamentId],
  );
  const rawRows = initialBatch
    ? await tx.query<{ id: string; row_number: number; source_ref: string; raw: Record<string, string> }>(
        `select id, row_number, source_ref, raw from import_row where batch_id = $1 order by row_number asc`,
        [initialBatch.id],
      )
    : [];

  const allEntries = await tx.query<{
    id: string;
    external_ref: string | null;
    import_row_id: string | null;
    declared_stream: string;
    declared_discipline: string;
    declared_format: string;
    declared_age_division: string;
    declared_class: string | null;
    registration_status: string;
    contingent_name: string;
  }>(
    `select e.id, e.external_ref, e.import_row_id, e.declared_stream, e.declared_discipline,
            e.declared_format, e.declared_age_division, e.declared_class, e.registration_status,
            c.name as contingent_name
     from entry e join contingent c on c.id = e.contingent_id
     where e.tournament_id = $1`,
    [tournamentId],
  );
  const allMembers = await tx.query<{ entry_id: string; position: number; athlete_id: string }>(
    `select entry_id, position, athlete_id from entry_member where tournament_id = $1 order by entry_id, position`,
    [tournamentId],
  );
  const allAthleteIds = [...new Set(allMembers.map((m) => m.athlete_id))];
  const effectiveAthletes = await loadEffectiveAthletes(tx, allAthleteIds);

  const entryByRowId = new Map<string, (typeof allEntries)[number]>();
  const entryByRef = new Map<string, (typeof allEntries)[number]>();
  for (const e of allEntries) {
    if (e.import_row_id) entryByRowId.set(e.import_row_id, e);
    if (e.external_ref) entryByRef.set(e.external_ref, e);
  }
  const athleteByRowId = new Map<string, EffectiveAthlete>();
  for (const a of effectiveAthletes.values()) {
    if (a.sourceImportRowId) athleteByRowId.set(a.sourceImportRowId, a);
  }
  const firstAthleteByEntryId = new Map<string, EffectiveAthlete>();
  for (const m of allMembers) {
    if (!firstAthleteByEntryId.has(m.entry_id)) {
      const a = effectiveAthletes.get(m.athlete_id);
      if (a) firstAthleteByEntryId.set(m.entry_id, a);
    }
  }

  const csvLines: string[] = [KOLEKTIF_2026_COLUMNS.join(',')];
  if (rawRows.length > 0) {
    for (const r of rawRows) {
      const rec: Record<string, string> = { ...r.raw };
      const liveEntry = entryByRowId.get(r.id) ?? entryByRef.get(r.source_ref);
      const liveAthlete =
        athleteByRowId.get(r.id) ?? (liveEntry ? firstAthleteByEntryId.get(liveEntry.id) : undefined);

      if (liveAthlete) {
        if (liveAthlete.correctedFields.has('FULL_NAME') && liveAthlete.fullName !== null) {
          rec['namalengkap'] = liveAthlete.fullName;
        }
        if (liveAthlete.correctedFields.has('GENDER') && liveAthlete.gender !== null) {
          rec['jeniskelamin'] = genderLabelForRuleSet(liveAthlete.gender, rs);
        }
        if (liveAthlete.correctedFields.has('BIRTH_DATE') && liveAthlete.birthDate !== null) {
          rec['tanggallahir'] = liveAthlete.birthDate;
        }
        if (liveAthlete.correctedFields.has('HEIGHT')) {
          rec['tinggibadan'] =
            liveAthlete.heightMm === null ? '' : (liveAthlete.heightMm / 10).toFixed(2);
        }
        if (liveAthlete.correctedFields.has('WEIGHT')) {
          rec['beratbadan'] =
            liveAthlete.weightG === null ? '' : (liveAthlete.weightG / 1000).toFixed(2);
        }
        if (liveAthlete.correctedFields.has('BELT') && liveAthlete.beltCode !== null) {
          rec['sabuk'] = beltSourceLabelForRuleSet(liveAthlete.beltCode, rs);
        }
      }

      if (liveEntry) {
        if (normalizeDivision(rec['divisi'] ?? '', rs).value !== liveEntry.declared_age_division) {
          rec['divisi'] = divisionLabelForRuleSet(liveEntry.declared_age_division, rs);
        }
        if (
          liveEntry.declared_format === 'INDIVIDUAL' &&
          liveEntry.declared_discipline === 'KYORUGI' &&
          liveEntry.declared_class !== null
        ) {
          const parsed = parseWeightClass(rec['class'] ?? '');
          if (parsed.kind !== 'CANONICAL' || parsed.code !== liveEntry.declared_class) {
            rec['class'] = liveEntry.declared_class;
          }
        }
        if (normalizeContingent(rec['tim_kontingen'] ?? '').value !== liveEntry.contingent_name) {
          rec['tim_kontingen'] = liveEntry.contingent_name;
          rec['nama_tim'] = liveEntry.contingent_name;
        }
      }

      csvLines.push(KOLEKTIF_2026_COLUMNS.map((col) => csvEscape(rec[col] ?? '')).join(','));
    }
  } else {
    // Fallback for tournaments seeded directly without an initial import_batch.
    for (const e of allEntries) {
      const a = firstAthleteByEntryId.get(e.id);
      const rec: Record<string, string> = {
        id_athlete: e.external_ref ?? e.id,
        nama_tim: e.contingent_name,
        nik: '',
        namalengkap: a?.fullName ?? '',
        jeniskelamin: a?.gender ? genderLabelForRuleSet(a.gender, rs) : '',
        tanggallahir: a?.birthDate ?? '',
        tinggibadan: a?.heightMm !== null && a?.heightMm !== undefined ? (a.heightMm / 10).toFixed(2) : '',
        beratbadan: a?.weightG !== null && a?.weightG !== undefined ? (a.weightG / 1000).toFixed(2) : '',
        sabuk: a?.beltCode ? beltSourceLabelForRuleSet(a.beltCode, rs) : '',
        klasifikasi: classificationLabelForRuleSet(e.declared_stream, e.declared_discipline, rs),
        divisi: divisionLabelForRuleSet(e.declared_age_division, rs),
        class:
          e.declared_discipline === 'KYORUGI' ? (e.declared_class ?? '') : e.declared_format,
        tim_kontingen: e.contingent_name,
      };
      csvLines.push(KOLEKTIF_2026_COLUMNS.map((col) => csvEscape(rec[col] ?? '')).join(','));
    }
  }

  const csvBytes = new TextEncoder().encode(`${csvLines.join('\n')}\n`);
  const intake = runIntake({
    sourceName: 'live-correction.csv',
    bytes: csvBytes,
    ruleSet: rs,
    treatDataIssuesAsWarning: true,
  });
  if (!intake.snapshot) {
    return {
      changed,
      snapshotId: null,
      snapshotEntries: [],
      ruleSetId: ruleSetRow.id,
      ruleSet: rs,
      ruleSetFingerprint: ruleSetRow.fingerprint,
    };
  }

  await tx.query(
    `update validation_issue
     set status = 'RESOLVED', resolved_at = now(), resolved_by = $2, resolution_note = $3
     where tournament_id = $1 and status = 'OPEN'`,
    [tournamentId, actorId, reason],
  );

  const persisted = await persistIntake(tx, {
    tournamentId,
    ruleSetId: ruleSetRow.id,
    actorId,
    result: intake,
    mode: 'REIMPORT',
    linkIssuesToLiveParticipants: true,
  });

  // Sync live entry eligibility with the re-validated snapshot (never touching terminal registrations).
  for (const se of intake.snapshot.entries) {
    const live = entryByRef.get(se.externalRef);
    if (!live) continue;
    if (['WITHDRAWN', 'DQ', 'NO_SHOW'].includes(live.registration_status)) continue;
    await tx.query(
      `update entry set eligibility_status = $1, eligibility_reasons = $2::jsonb where id = $3`,
      [se.eligibility, JSON.stringify(se.blockingReasons), live.id],
    );
  }

  return {
    changed,
    snapshotId: persisted.snapshotId,
    snapshotEntries: intake.snapshot.entries,
    ruleSetId: ruleSetRow.id,
    ruleSet: rs,
    ruleSetFingerprint: ruleSetRow.fingerprint,
  };
}
