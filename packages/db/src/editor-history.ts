import { fingerprint } from '@bagantkd/shared';

import type { SqlExecutor } from './intake-repository.js';

interface EditorState {
  pools: readonly { id: string }[];
  members: readonly { entry_id: string }[];
  brackets: readonly unknown[];
  slots: readonly unknown[];
  matches: readonly unknown[];
}

export async function readEditorState(tx: SqlExecutor, revisionId: string): Promise<EditorState> {
  const [row] = await tx.query<EditorState>(
    `select
       (select coalesce(jsonb_agg(p order by p.id), '[]') from pool p where p.revision_id = $1) as pools,
       (select coalesce(jsonb_agg(pm order by pm.entry_id), '[]') from pool_member pm where pm.revision_id = $1) as members,
       (select coalesce(jsonb_agg(b order by b.id), '[]') from bracket b where b.revision_id = $1) as brackets,
       (select coalesce(jsonb_agg(s order by s.bracket_id, s.position), '[]')
        from bracket_slot s join bracket b on b.id = s.bracket_id where b.revision_id = $1) as slots,
       (select coalesce(jsonb_agg(m order by m.id), '[]') from match m where m.revision_id = $1) as matches`,
    [revisionId],
  );
  return row!;
}

/** Restore a server-recorded snapshot only if the draft is still on the expected side of the change. */
export async function restoreEditorChange(
  tx: SqlExecutor,
  revisionId: string,
  commandId: string,
  direction: 'UNDO' | 'REDO',
): Promise<string | null> {
  const [change] = await tx.query<{ previous: EditorState | null; next: EditorState | null; last_direction: string | null }>(
    `select a.before->'editorState' as previous, a.after->'editorState' as next,
       (select r.after->>'historyDirection' from audit_event r
        where r.subject_id = $1 and r.action = 'RESTORE_EDITOR_CHANGE' and r.correlation_id = $2
        order by r.seq desc limit 1) as last_direction
     from audit_event a where a.subject_id = $1 and a.command_id::text = $2`,
    [revisionId, commandId],
  );
  if (!change?.previous || !change.next) return 'Riwayat perubahan ini tidak tersedia.';
  if ((change.last_direction === 'UNDO') !== (direction === 'REDO'))
    return 'Perubahan ini sudah berada pada kondisi yang diminta.';
  const [expected, target] = direction === 'UNDO'
    ? [change.next, change.previous]
    : [change.previous, change.next];
  const current = await readEditorState(tx, revisionId);
  if (fingerprint(current) !== fingerprint(expected))
    return 'Bagan sudah berubah sejak tindakan ini. Undo atau Redo tidak diterapkan.';

  const poolIds = target.pools.map((pool) => pool.id);
  const [exportedPool] = await tx.query<{ id: string }>(
    `select p.id from pool p join export_artifact e on e.pool_id = p.id
     where p.revision_id = $1 and not (p.id = any($2::uuid[])) limit 1`,
    [revisionId, poolIds],
  );
  if (exportedPool) return 'Pool yang akan dihapus sudah memiliki riwayat ekspor.';
  const currentMemberIds = new Set(current.members.map((member) => member.entry_id));
  const restored = target.members.filter((member) => !currentMemberIds.has(member.entry_id));
  if (restored.length > 0) {
    const [inactive] = await tx.query<{ id: string }>(
      `select id from entry where id = any($1::uuid[]) and registration_status not in ('REGISTERED', 'VERIFIED') limit 1`,
      [restored.map((member) => member.entry_id)],
    );
    if (inactive) return 'Perubahan ini akan mengembalikan peserta yang sudah tidak aktif.';
  }

  await tx.query('delete from match where revision_id = $1', [revisionId]);
  await tx.query(
    'delete from bracket_slot where bracket_id in (select id from bracket where revision_id = $1)',
    [revisionId],
  );
  await tx.query('delete from bracket where revision_id = $1', [revisionId]);
  await tx.query('delete from pool_member where revision_id = $1', [revisionId]);
  await tx.query('delete from pool where revision_id = $1 and not (id = any($2::uuid[]))', [revisionId, poolIds]);
  await tx.query(
    `insert into pool select * from jsonb_populate_recordset(null::pool, $1::jsonb)
     on conflict (id) do update set is_walkover = excluded.is_walkover, metrics = excluded.metrics,
       explanation = excluded.explanation`,
    [JSON.stringify(target.pools)],
  );
  await tx.query('insert into pool_member select * from jsonb_populate_recordset(null::pool_member, $1::jsonb)', [
    JSON.stringify(target.members),
  ]);
  await tx.query('insert into bracket select * from jsonb_populate_recordset(null::bracket, $1::jsonb)', [
    JSON.stringify(target.brackets),
  ]);
  await tx.query('insert into bracket_slot select * from jsonb_populate_recordset(null::bracket_slot, $1::jsonb)', [
    JSON.stringify(target.slots),
  ]);
  await tx.query('insert into match select * from jsonb_populate_recordset(null::match, $1::jsonb)', [
    JSON.stringify(target.matches),
  ]);
  return null;
}
