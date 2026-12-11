'use client';

import {
  KYORUGI_REST_SLOTS,
  orderArenaPools,
  poomsaePoolMovement,
  resolveArenaMatchNumbers,
} from '@bagantkd/shared';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';

import { BracketView } from '../../../../../components/BracketView';
import { ReasonPrompt } from '../../../../../components/CommandFeedback';
import { EntryMovementBadge } from '../../../../../components/EntryMovementBadge';
import { ExportPanel } from '../../../../../components/ExportPanel';
import { RevisionConflictBanner } from '../../../../../components/RevisionConflictBanner';
import { ScheduleDrawActions } from '../../../../../components/ScheduleDrawActions';
import {
  api,
  newIdempotencyKey,
  type CommandOutcome,
  type CommandVerdict,
  type EntryDisplay,
  type SessionCategory,
} from '../../../../../lib/api';
import { friendlyCommandRefusal, friendlyMessage, runCommand } from '../../../../../lib/command-error';
import { useDevAuth } from '../../../../../lib/dev-auth';
import {
  ageDivisionLabel,
  categoryKeyDims,
  formatCategoryLabel,
  humanizeCode,
} from '../../../../../lib/id-labels';
import { isDraft } from '../../../../../lib/lifecycle';
import { useApiSWR } from '../../../../../lib/use-api-swr';

type CommandCall = (reason: string | null) => Promise<CommandOutcome>;
const POOL_ORDER_DRAG_TYPE = 'application/x-bagantkd-pool-order';
type PoolDropSide = 'before' | 'after';

function poolDropSide(event: React.DragEvent<HTMLElement>): PoolDropSide {
  const { top, height } = event.currentTarget.getBoundingClientRect();
  return event.clientY < top + height / 2 ? 'before' : 'after';
}

type MoveOp = {
  entryId: string;
  toPoolUid: string;
  mergeBye?: true;
  splitBye?: true;
  changeWeightClass?: true;
};
type HistoryDirection = 'UNDO' | 'REDO';
type HistoryStep =
  | { commandId: string; applyView?: (direction: HistoryDirection) => void }
  | { matchId: string; before: number | null; after: number | null }
  | { applyView: (direction: HistoryDirection) => void };

const fmtHeight = (mm: number | null): string => (mm !== null ? `${Math.round(mm / 10)} cm` : '·');
const fmtWeight = (g: number | null): string => (g !== null ? `${(g / 1000).toFixed(1)} kg` : '·');
const fmtBelt = (label: string | null, code: string | null): string =>
  label ?? (code ? humanizeCode(code) : '·');
const genderWord = (g: string | null): string => (g === 'MALE' ? 'Putra' : g === 'FEMALE' ? 'Putri' : '·');
type SessionPool = SessionCategory['pools'][number];

const movedByeEntryIds = (pool: SessionPool): string[] =>
  pool.byeTransfers?.map((transfer) => transfer.entryId) ?? [];

const hasPoolDataProblem = (pool: SessionPool): boolean =>
  pool.isWalkover !== (pool.members.length === 1) ||
  (pool.bracket !== null && pool.bracket.entries !== pool.members.length);

function compatibleCategories(from: SessionCategory['category'], to: SessionCategory['category']) {
  return (
    from.stream === to.stream &&
    from.discipline === to.discipline &&
    from.gender === to.gender &&
    from.format === to.format &&
    categoryKeyDims(from.category_key).get('AGE_DIVISION') ===
      categoryKeyDims(to.category_key).get('AGE_DIVISION')
  );
}

function compatibleByeCategories(from: SessionCategory['category'], to: SessionCategory['category']) {
  return from.stream === 'SEMI_PRESTASI' && compatibleCategories(from, to);
}

function canChangeWeightClass(from: SessionCategory['category'], to: SessionCategory['category']) {
  const fromClass = categoryKeyDims(from.category_key).get('WEIGHT_CLASS');
  const toClass = categoryKeyDims(to.category_key).get('WEIGHT_CLASS');
  return (
    from.discipline === 'KYORUGI' &&
    compatibleCategories(from, to) &&
    fromClass !== undefined &&
    toClass !== undefined &&
    fromClass !== toClass
  );
}

/** One pool's rows within a category table — the whole `<tbody>` is the drop target, mirroring
 * PoolCard's "whole card is a drop zone" pattern, just laid out as dense spreadsheet rows instead
 * of cards (per the team's request: match the committee's own SPS arena-tab look). The "Pool N"
 * heading row only appears when a category actually has more than one pool to switch between --
 * most categories here have exactly one, so nothing extra clutters the common case. */
function PoolRows({
  poolLabel,
  movement,
  members,
  editable,
  transferredByeEntryIds,
  onDropEntry,
  onDragStartEntry,
}: {
  poolLabel: string | null;
  movement?: string;
  members: readonly EntryDisplay[];
  editable: boolean;
  transferredByeEntryIds: readonly string[];
  onDropEntry: (entryId: string) => void;
  onDragStartEntry: (e: React.DragEvent, entryId: string) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <tbody
      className={over ? 'session-pool-over' : undefined}
      onDragOver={(e) => {
        if (!editable || e.dataTransfer.types.includes(POOL_ORDER_DRAG_TYPE)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!editable) return;
        e.preventDefault();
        setOver(false);
        const entryId = e.dataTransfer.getData('text/entry-id');
        if (entryId) onDropEntry(entryId);
      }}
    >
      {poolLabel ? (
        <tr>
          <td colSpan={movement === undefined ? 7 : 8} className="session-pool-heading">
            {poolLabel}
          </td>
        </tr>
      ) : null}
      {members.map((m) => {
        const a = m.athletes[0];
        return (
          <tr
            key={m.entryId}
            className="session-row"
            draggable={editable}
            onDragStart={(e) => onDragStartEntry(e, m.entryId)}
          >
            <td>
              <code style={{ fontSize: 11 }}>{m.externalRef ?? '·'}</code>
            </td>
            <td style={{ fontWeight: 600 }}>
              {editable ? <span className="session-row-handle" aria-hidden="true" /> : null}
              {m.displayName}
              <EntryMovementBadge
                movement={m.movement}
                transferredBye={transferredByeEntryIds.includes(m.entryId)}
              />
            </td>
            {movement === undefined ? null : <td>{movement}</td>}
            <td>{m.contingent}</td>
            <td>{genderWord(a?.gender ?? null)}</td>
            <td className="num">{fmtHeight(a?.heightMm ?? null)}</td>
            <td className="num">{fmtWeight(a?.weightG ?? null)}</td>
            <td>{fmtBelt(a?.beltLabel ?? null, a?.beltCode ?? null)}</td>
          </tr>
        );
      })}
      {members.length === 0 ? (
        <tr>
          <td colSpan={movement === undefined ? 7 : 8} style={{ color: 'var(--text-dim)' }}>
            Belum ada peserta
          </td>
        </tr>
      ) : null}
    </tbody>
  );
}

function CategoryTable({
  cat,
  blockLabel,
  matchNumbers,
  includeByeNumbers,
  editable,
  savingMatchId,
  onMove,
  onSetDisplayNo,
  onSwapEntries,
}: {
  cat: SessionCategory;
  blockLabel: string;
  matchNumbers: ReadonlyMap<string, number>;
  includeByeNumbers: boolean;
  editable: boolean;
  savingMatchId: string | null;
  onMove: (entryId: string, toPoolUid: string) => void;
  onSetDisplayNo: (matchId: string, displayNo: number | null) => void;
  onSwapEntries: (entryIdA: string, entryIdB: string) => void;
}) {
  const multiPool = cat.pools.length > 1;
  const hasBracket = cat.pools.some((p) => p.isWalkover || p.bracket?.matches.length);
  const [view, setView] = useState<'tabel' | 'bracket'>('tabel');
  const isPoomsae = cat.category.discipline === 'POOMSAE';
  const movementLabel = (pool: SessionCategory['pools'][number]) => {
    if (!isPoomsae) return undefined;
    const movement = poomsaePoolMovement(cat.category.movement, pool.explanation);
    return movement ? humanizeCode(movement) : '·';
  };
  // Every swap and "No." edit already saves itself immediately (runCommand fires on the action
  // itself, no separate draft state) -- this button doesn't send anything of its own. It exists
  // because the team asked for an explicit, visible confirmation that their changes are saved,
  // not because anything here is actually held back waiting for it.
  const [justSaved, setJustSaved] = useState(false);
  const dims = categoryKeyDims(cat.category.category_key);
  const ageDivision = dims.get('AGE_DIVISION');
  const weightClass = dims.get('WEIGHT_CLASS');
  const categoryLabels = {
    divisi: ageDivision ? ageDivisionLabel(ageDivision) : '·',
    // The committee's reference table shows the weight class as its raw rule-set code (e.g. "-42",
    // "+78"), not a spelled-out "Under/Over ... kg" phrase.
    kelas: isPoomsae
      ? cat.category.format
      : weightClass && weightClass !== 'INDIVIDUAL' && weightClass !== 'PAIR' && weightClass !== 'TEAM'
        ? weightClass
        : '·',
  };

  return (
    <section className="panel">
      <h3 style={{ marginTop: 0, marginBottom: 14 }}>{blockLabel}</h3>

      {editable && cat.pools.some((pool) => pool.isWalkover) ? (
        <p style={{ color: 'var(--text-dim)' }}>
          Seret peserta BYE ke pool tujuan untuk menggabungkan kelas.
        </p>
      ) : null}

      {hasBracket ? (
        <div className="session-view-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'tabel'}
            className={view === 'tabel' ? 'active' : ''}
            onClick={() => setView('tabel')}
          >
            Tabel
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'bracket'}
            className={view === 'bracket' ? 'active' : ''}
            onClick={() => setView('bracket')}
          >
            Bracket
          </button>
        </div>
      ) : null}

      {view === 'tabel' || !hasBracket ? (
        <>
          {multiPool ? (
            <p style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 0 }}>
              Kategori ini punya {cat.pools.length} pool. Geser (drag) nama peserta ke bagian pool lain di
              bawah untuk memindahkannya ke pool itu. Untuk menukar posisi dua peserta tertentu (sesama pool
              atau beda pool), gunakan tab Bracket.
            </p>
          ) : null}
          <div style={{ overflowX: 'auto' }}>
            <table className="session-table">
              <colgroup>
                <col className="col-id" />
                <col className="col-nama" />
                {isPoomsae ? <col style={{ width: 100 }} /> : null}
                <col className="col-kontingen" />
                <col className="col-kelamin" />
                <col className="col-tinggi" />
                <col className="col-berat" />
                <col className="col-sabuk" />
              </colgroup>
              <thead>
                <tr>
                  <th>ID Atlet</th>
                  <th>Nama</th>
                  {isPoomsae ? <th>Gerakan</th> : null}
                  <th>Kontingen</th>
                  <th>Kelamin</th>
                  <th>Tinggi</th>
                  <th>Berat</th>
                  <th>Sabuk</th>
                </tr>
              </thead>
              {cat.pools.map((p) => (
                <PoolRows
                  key={p.id}
                  poolLabel={multiPool ? `Pool ${p.ordinal}` : null}
                  movement={movementLabel(p)}
                  members={p.members}
                  editable={editable}
                  transferredByeEntryIds={movedByeEntryIds(p)}
                  onDropEntry={(entryId) => onMove(entryId, p.poolUid)}
                  onDragStartEntry={(e, entryId) => e.dataTransfer.setData('text/entry-id', entryId)}
                />
              ))}
            </table>
          </div>
        </>
      ) : (
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 10 }}>
            Nomor pertandingan: isi kotak &quot;No.&quot; di bawah tiap pertandingan.
            {editable
              ? ' Geser (drag) nama peserta ke peserta lain untuk menukar posisi mereka -- bisa sesama pool maupun beda pool, selama masih satu kategori.'
              : ''}
          </div>
          {cat.pools.map((p) => {
            const movement = movementLabel(p);
            return (
              <div key={p.id}>
                {p.bracket?.matches.length ? (
                  <BracketView
                    bracket={{
                      ...p.bracket,
                      matches: p.bracket.matches.map((match) => ({
                        ...match,
                        resolvedDisplayNo: matchNumbers.get(match.matchUid) ?? null,
                      })),
                    }}
                    byeDisplayNo={matchNumbers.get(p.id)}
                    editByeNumber={p.isWalkover && !includeByeNumbers}
                    transferredByeEntryIds={movedByeEntryIds(p)}
                    editable
                    savingMatchId={savingMatchId}
                    categoryLabels={{ ...categoryLabels, gerakan: movement }}
                    onSetDisplayNo={onSetDisplayNo}
                    onSwapEntries={editable ? onSwapEntries : undefined}
                  />
                ) : p.isWalkover ? (
                  <p>
                    {p.members[0]?.displayName}
                    <EntryMovementBadge
                      movement={p.members[0]?.movement}
                      transferredBye={movedByeEntryIds(p).length > 0}
                    />
                    {movement ? ` · ${movement}` : ''}
                    {matchNumbers.has(p.id) ? ` · No. ${matchNumbers.get(p.id)}` : ''}
                  </p>
                ) : null}
              </div>
            );
          })}
          {editable ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 8,
                marginTop: 12,
              }}
            >
              {justSaved ? <span style={{ color: 'var(--green)', fontSize: 12 }}>Tersimpan</span> : null}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setJustSaved(true);
                  setTimeout(() => setJustSaved(false), 2000);
                }}
              >
                Simpan
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

export default function SesiPage() {
  const { id, revisionId } = useParams<{ id: string; revisionId: string }>();
  const searchParams = useSearchParams();
  const dayNumber = searchParams.get('dayNumber');
  const arenaCode = searchParams.get('arenaCode');
  const slotLabel = dayNumber && arenaCode ? `DAY ${dayNumber} · Arena ${arenaCode}` : null;
  const { actorId, role } = useDevAuth();
  const [conflict, setConflict] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [savingMatchId, setSavingMatchId] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    call: CommandCall;
    verdict: CommandVerdict;
    onApplied?: (outcome: CommandOutcome) => void;
    description?: string;
  } | null>(null);
  const [reasonBusy, setReasonBusy] = useState(false);
  const [byeNumbersByArena, setByeNumbersByArena] = useState<Record<string, boolean>>({});
  const [showEmptyPoolsByArena, setShowEmptyPoolsByArena] = useState<Record<string, boolean>>({});
  const [byeMerge, setByeMerge] = useState<{ source: string; target: string } | null>(null);
  const [mergeBusy, setMergeBusy] = useState(false);
  const [addingPool, setAddingPool] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [undoStack, setUndoStack] = useState<HistoryStep[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryStep[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [splitByePoolUid, setSplitByePoolUid] = useState<string | null>(null);
  const undoRef = useRef<() => void>(() => {});
  const redoRef = useRef<() => void>(() => {});
  const [poolOrders, setPoolOrders] = useState<Record<string, readonly string[]>>({});
  const [draggedPoolUid, setDraggedPoolUid] = useState<string | null>(null);
  const [poolDropTarget, setPoolDropTarget] = useState<{ uid: string; side: PoolDropSide } | null>(null);
  const arenaKey = JSON.stringify([revisionId, dayNumber, arenaCode]);
  const orderStorageKey = `bagantkd.pool-order.${arenaKey}`;
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
  }, [revisionId]);
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(orderStorageKey) ?? 'null');
      if (Array.isArray(stored) && stored.every((value: unknown) => typeof value === 'string'))
        setPoolOrders((current) => ({ ...current, [arenaKey]: stored }));
    } catch {
      // Session ordering still works if local storage is unavailable.
    }
  }, [arenaKey, orderStorageKey]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        (event.shiftKey ? redoRef : undoRef).current();
      } else if (event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redoRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
  const includeByeNumbers = byeNumbersByArena[arenaKey] ?? true;
  const showEmptyPools = showEmptyPoolsByArena[arenaKey] ?? false;

  const {
    data: revision,
    mutate: mutateRevision,
    error: revisionError,
  } = useApiSWR(actorId ? ['revision', revisionId, actorId] : null, () => api.revision(actorId, revisionId));
  const {
    data: session,
    mutate: mutateSession,
    error: sessionError,
    isLoading,
  } = useApiSWR(actorId ? ['session', revisionId, actorId, dayNumber, arenaCode] : null, () =>
    api.session(actorId, revisionId, dayNumber ? Number(dayNumber) : undefined, arenaCode ?? undefined),
  );

  const reload = () => {
    setConflict(false);
    return Promise.all([mutateRevision(), mutateSession()]);
  };

  if (revisionError || sessionError)
    return (
      <main className="content state-error">Gagal memuat: {(revisionError ?? sessionError)?.message}</main>
    );
  if (isLoading || !revision || !session) return <main className="content state-loading">Memuat sesi…</main>;
  if (session.length === 0)
    return <main className="content state-empty">Belum ada kategori pada revisi ini.</main>;

  const editable = isDraft(revision.lifecycle);
  const poolCategories = session.filter(({ category }) => category.supports_pools);
  const allPools = session.flatMap(({ category, pools }) =>
    pools.map((pool) => ({ ...pool, discipline: category.discipline, category })),
  );
  const customOrder = poolOrders[arenaKey] ?? [];
  const rankedUids = new Set(customOrder);
  const orderedPools = [...orderArenaPools(
    allPools.filter((pool) => rankedUids.has(pool.poolUid)),
    customOrder,
  )];
  for (const pool of allPools) {
    if (rankedUids.has(pool.poolUid)) continue;
    const lastInClass = orderedPools.findLastIndex(
      (other) => other.category.category_id === pool.category.category_id,
    );
    orderedPools.splice(lastInClass < 0 ? orderedPools.length : lastInClass + 1, 0, pool);
  }
  const pools = orderedPools.filter((pool) => pool.members.length > 0);
  const visiblePools = showEmptyPools ? orderedPools : pools;
  const poolOrder = customOrder.length ? pools.map((pool) => pool.poolUid) : undefined;
  const poolLabel = (pool: (typeof pools)[number]) =>
    `${formatCategoryLabel(pool.category)} · Pool ${pool.ordinal}`;
  const byUid = new Map(allPools.map((pool) => [pool.poolUid, pool]));
  const byEntry = new Map(
    pools.flatMap((pool) => pool.members.map((member) => [member.entryId, pool] as const)),
  );
  const mergeSource = byeMerge ? byUid.get(byeMerge.source) : undefined;
  const mergeTarget = byeMerge ? byUid.get(byeMerge.target) : undefined;
  const splitSource = splitByePoolUid ? byUid.get(splitByePoolUid) : undefined;
  const splitTargetsFor = (source: (typeof pools)[number]) =>
    allPools.filter(
      (target) => target.members.length === 0 && compatibleByeCategories(source.category, target.category),
    );
  const splitTargets = splitSource ? splitTargetsFor(splitSource) : [];
  const savePoolOrder = (uids: readonly string[]) => {
    setPoolOrders((current) => ({ ...current, [arenaKey]: uids }));
    try {
      localStorage.setItem(orderStorageKey, JSON.stringify(uids));
    } catch {
      // Keep the ordering in the current page.
    }
  };
  const changePoolOrder = (uids: readonly string[]) => {
    const previous = poolOrders[arenaKey] ?? [];
    savePoolOrder(uids);
    recordHistory({ applyView: (direction) => savePoolOrder(direction === 'UNDO' ? previous : uids) });
  };
  const reorderPool = (source: string, target: string, side: PoolDropSide) => {
    const next = pools.map((pool) => pool.poolUid);
    const from = next.indexOf(source);
    if (from < 0 || source === target) return;
    next.splice(from, 1);
    const targetIndex = next.indexOf(target);
    if (targetIndex < 0) return;
    const to = targetIndex + (side === 'after' ? 1 : 0);
    if (to === from) return;
    next.splice(to, 0, source);
    changePoolOrder(next);
  };
  const { numbers: matchNumbers, restConflict } = resolveArenaMatchNumbers(pools, includeByeNumbers);
  const arena = dayNumber && arenaCode ? { dayNumber: Number(dayNumber), arenaCode } : undefined;

  /**
   * Runs a command through the server's canonical verdict (AUD-005), same pattern as the
   * category-detail page's own withOutcomeHandling: applied -> reload; REASON_REQUIRED -> hold the
   * call and ask for a reason via ReasonPrompt, then resend the SAME call with it (a fresh
   * idempotency key is baked into `call` itself); any other refusal -> plain banner, nothing changed.
   * Without this, a swap/move that merely degrades grouping quality (not a hard violation) had no
   * way to proceed at all from this page -- the same action the Bracket/Tabel tabs' own text
   * promises is possible (any pool, any category member) was silently blocked.
   */
  const withOutcomeHandling = async (
    call: CommandCall,
    reason: string | null = null,
    onApplied?: (outcome: CommandOutcome) => void,
    description?: string,
  ) => {
    const result = await runCommand(() => call(reason));
    if (result.ok) {
      setPending(null);
      setBanner(null);
      await reload();
      onApplied?.(result.outcome);
    } else if (result.code === 'REVISION_CONFLICT') {
      setPending(null);
      setConflict(true);
      setHistoryBusy(false);
    } else if (result.code === 'REASON_REQUIRED' && result.verdict) {
      setPending({ call, verdict: result.verdict, onApplied, description });
    } else {
      setPending(null);
      setHistoryBusy(false);
      setBanner(friendlyCommandRefusal(result) ?? friendlyMessage(result.code, result.message));
    }
  };

  const recordHistory = (step: HistoryStep) => {
    setUndoStack((stack) => [...stack, step]);
    setRedoStack([]);
  };

  const resetDraw = async () => {
    setResetting(true);
    const revisionKey = JSON.stringify([revisionId]).slice(0, -1) + ',';
    const storagePrefix = `bagantkd.pool-order.${revisionKey}`;
    const savedOrders = new Map<string, string>();
    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (key?.startsWith(storagePrefix)) savedOrders.set(key, localStorage.getItem(key) ?? '[]');
      }
    } catch {
      // Local storage is optional for arena settings.
    }
    const applyView = (direction: HistoryDirection) => {
      const restore = <T,>(current: Record<string, T>, previous: Record<string, T>) => ({
        ...Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(revisionKey))),
        ...(direction === 'UNDO'
          ? Object.fromEntries(Object.entries(previous).filter(([key]) => key.startsWith(revisionKey)))
          : {}),
      });
      setPoolOrders((current) => restore(current, poolOrders));
      setByeNumbersByArena((current) => restore(current, byeNumbersByArena));
      setShowEmptyPoolsByArena((current) => restore(current, showEmptyPoolsByArena));
      try {
        for (const [key, value] of savedOrders) {
          if (direction === 'UNDO') localStorage.setItem(key, value);
          else localStorage.removeItem(key);
        }
      } catch {
        // The in-memory arena settings have already been updated.
      }
    };
    try {
      await withOutcomeHandling(
        () => api.resetDraw(actorId, revisionId, {
          expectedLockVersion: revision.lock_version,
          idempotencyKey: newIdempotencyKey(),
        }),
        null,
        (outcome) => {
          applyView('REDO');
          recordHistory({ commandId: outcome.commandRowId, applyView });
        },
      );
    } finally {
      setResetting(false);
      setConfirmReset(false);
    }
  };

  const addPool = async (categoryId: string) => {
    setAddingPool(true);
    try {
      await withOutcomeHandling(
        () =>
          api.addPool(actorId, revisionId, {
            categoryId,
            expectedLockVersion: revision.lock_version,
            idempotencyKey: newIdempotencyKey(),
          }),
        null,
        (outcome) => {
          const applyView = (direction: HistoryDirection) => setShowEmptyPoolsByArena(
            (current) => ({ ...current, [arenaKey]: direction === 'UNDO' ? showEmptyPools : true }),
          );
          applyView('REDO');
          recordHistory({ commandId: outcome.commandRowId, applyView });
        },
      );
    } finally {
      setAddingPool(false);
    }
  };

  const sendMove = ({ entryId, toPoolUid, mergeBye, splitBye, changeWeightClass }: MoveOp): CommandCall => (reason) =>
    api.moveEntry(actorId, revisionId, {
      entryId,
      toPoolUid,
      ...(mergeBye ? { mergeBye } : {}),
      ...(splitBye ? { splitBye } : {}),
      ...(changeWeightClass ? { changeWeightClass } : {}),
      toSlot: null,
      expectedLockVersion: revision.lock_version,
      idempotencyKey: newIdempotencyKey(),
      reason,
      complaintId: null,
    });

  const moveEntry = (move: MoveOp, description?: string) =>
    withOutcomeHandling(
      sendMove(move),
      null,
      (outcome) => recordHistory({ commandId: outcome.commandRowId }),
      description,
    );

  const changeWeightClass = (entryId: string, source: (typeof pools)[number], target: (typeof pools)[number]) => {
    const member = source.members.find((entry) => entry.entryId === entryId);
    if (!member) return;
    setByeMerge(null);
    void moveEntry(
      { entryId, toPoolUid: target.poolUid, changeWeightClass: true },
      `Pindahkan ${member.displayName} dari ${poolLabel(source)} ke ${poolLabel(target)}? Kedua bagan dibuat ulang dan nomor pertandingan manual pada kedua pool direset.`,
    );
  };

  const splitByeEntry = (entryId: string, toPoolUid: string) => {
    setSplitByePoolUid(null);
    setMergeBusy(true);
    void moveEntry({ entryId, toPoolUid, splitBye: true }).finally(() => setMergeBusy(false));
  };

  const handleMove = (entryId: string, toPoolUid: string) => {
    const source = byEntry.get(entryId);
    const target = byUid.get(toPoolUid);
    if (!source || !target || source.id === target.id) return;
    if (target.members.length === 0 && movedByeEntryIds(source).includes(entryId)) {
      if (!compatibleByeCategories(source.category, target.category)) {
        setBanner('Pilih pool kosong dengan disiplin, kelompok usia, jenis kelamin, dan format yang sama.');
        return;
      }
      splitByeEntry(entryId, target.poolUid);
    } else if (
      source.isWalkover &&
      compatibleByeCategories(source.category, target.category) &&
      (target.members.length > 0 || source.category.category_id !== target.category.category_id)
    ) {
      setBanner(null);
      setByeMerge({ source: source.poolUid, target: toPoolUid });
    } else if (source.category.category_id !== target.category.category_id) {
      if (canChangeWeightClass(source.category, target.category)) changeWeightClass(entryId, source, target);
      else setBanner('Pilih kelas berat Kyorugi dengan kelompok usia, jenis kelamin, format, dan jenis kompetisi yang sama.');
    } else {
      void moveEntry({ entryId, toPoolUid });
    }
  };

  const confirmByeMerge = (from: (typeof pools)[number], to: (typeof pools)[number]) => {
    const entry = from.members[0];
    if (!entry) return;
    setByeMerge(null);
    setMergeBusy(true);
    void moveEntry({ entryId: entry.entryId, toPoolUid: to.poolUid, mergeBye: true }).finally(() => setMergeBusy(false));
  };

  const handleBracketDrop = (entryIdA: string, entryIdB: string) => {
    const source = byEntry.get(entryIdA);
    const target = byEntry.get(entryIdB);
    if (!source || !target) return;
    if (source.isWalkover || source.category.category_id !== target.category.category_id) {
      handleMove(entryIdA, target.poolUid);
      return;
    }
    void withOutcomeHandling((reason) =>
      api.swapEntry(actorId, revisionId, {
        entryA: entryIdA,
        entryB: entryIdB,
        expectedLockVersion: revision.lock_version,
        idempotencyKey: newIdempotencyKey(),
        reason,
        complaintId: null,
      }),
      null,
      (outcome) => recordHistory({ commandId: outcome.commandRowId }),
    );
  };

  const applyHistory = (direction: HistoryDirection) => {
    const step = (direction === 'UNDO' ? undoStack : redoStack).at(-1);
    if (!step || historyBusy || addingPool || pending || confirmReset || savingMatchId || mergeBusy) return;
    const applied = () => {
      if ('applyView' in step) step.applyView?.(direction);
      if (direction === 'UNDO') {
        setUndoStack((stack) => stack.slice(0, -1));
        setRedoStack((stack) => [...stack, step]);
      } else {
        setRedoStack((stack) => stack.slice(0, -1));
        setUndoStack((stack) => [...stack, step]);
      }
      setHistoryBusy(false);
    };
    const command = {
      expectedLockVersion: revision.lock_version,
      idempotencyKey: newIdempotencyKey(),
    };
    if ('commandId' in step) {
      setHistoryBusy(true);
      void withOutcomeHandling(
        () => api.restoreEditorChange(actorId, revisionId, { ...command, direction, commandId: step.commandId }),
        null,
        applied,
      );
    } else if ('matchId' in step) {
      setHistoryBusy(true);
      void withOutcomeHandling(
        () => api.setMatchDisplayNo(actorId, revisionId, {
          ...command,
          matchId: step.matchId,
          displayNo: direction === 'UNDO' ? step.before : step.after,
        }),
        null,
        applied,
      );
    } else {
      applied();
    }
  };
  const undo = () => applyHistory('UNDO');
  const redo = () => applyHistory('REDO');
  undoRef.current = undo;
  redoRef.current = redo;

  const handleSetDisplayNo = async (matchId: string, displayNo: number | null) => {
    const previousDisplayNo = session
      .flatMap((category) => category.pools)
      .flatMap((pool) => pool.bracket?.matches ?? [])
      .find((match) => match.id === matchId)?.displayNo ?? null;
    setSavingMatchId(matchId);
    try {
      const result = await runCommand(() =>
        api.setMatchDisplayNo(actorId, revisionId, {
          matchId,
          displayNo,
          expectedLockVersion: revision.lock_version,
          idempotencyKey: newIdempotencyKey(),
        }),
      );
      if (result.ok) {
        setBanner(null);
        await reload();
        recordHistory(editable
          ? { commandId: result.outcome.commandRowId }
          : { matchId, before: previousDisplayNo, after: displayNo });
      } else if (result.code === 'REVISION_CONFLICT') {
        setConflict(true);
      } else {
        setBanner(friendlyCommandRefusal(result) ?? friendlyMessage(result.code, result.message));
      }
    } finally {
      setSavingMatchId(null);
    }
  };

  return (
    <main className="content content-wide">
      <ExportPanel
        revisionId={revisionId}
        revisionLifecycle={revision.lifecycle}
        availableTypes={['SEMI_PRESTASI_COMPACT_DRAW_SHEET', 'TOURNAMENT_DRAW_BOOK']}
        slotLabel={slotLabel ?? undefined}
        sessionOptions={{
          ...(arena ? { arena } : {}),
          includeByeNumbers,
          ...(poolOrder ? { poolOrder } : {}),
        }}
        disabled={savingMatchId !== null || addingPool || mergeBusy || pending !== null || byeMerge !== null || resetting}
      />

      {arena && role && role !== 'VIEWER' ? (
        <ScheduleDrawActions actorId={actorId} tournamentId={id} {...arena} />
      ) : null}

      {editable && role && role !== 'VIEWER' && poolCategories.length > 0 ? (
        <form
          key={arenaKey}
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 16 }}
          onSubmit={(event) => {
            event.preventDefault();
            const categoryId = new FormData(event.currentTarget).get('categoryId');
            if (!addingPool && typeof categoryId === 'string' && categoryId) void addPool(categoryId);
          }}
        >
          <label htmlFor="pool-category">Kategori pool baru</label>
          <select id="pool-category" name="categoryId" disabled={addingPool}>
            {poolCategories.map(({ category }) => (
              <option key={category.category_id} value={category.category_id}>
                {formatCategoryLabel(category)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="btn"
            disabled={addingPool || mergeBusy || historyBusy || pending !== null || savingMatchId !== null}
          >
            {addingPool ? 'Menambahkan…' : 'Tambah pool'}
          </button>
        </form>
      ) : null}

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button type="button" className="btn" disabled={!undoStack.length || addingPool || historyBusy || pending !== null} onClick={undo}>
          Undo
        </button>
        <button type="button" className="btn" disabled={!redoStack.length || addingPool || historyBusy || pending !== null} onClick={redo}>
          Redo
        </button>
        <span style={{ color: 'var(--text-dim)', alignSelf: 'center', fontSize: 12 }}>
          Ctrl/⌘ Z · Ctrl/⌘ Y · Ctrl/⌘ Shift Z
        </span>
        {editable && role && role !== 'VIEWER' ? (
          <button
            type="button"
            className="btn"
            disabled={addingPool || historyBusy || mergeBusy || pending !== null || savingMatchId !== null}
            onClick={() => setConfirmReset(true)}
          >
            Reset ke semula
          </button>
        ) : null}
      </div>

      {poolOrder ? (
        <button type="button" className="btn" style={{ marginBottom: 16 }} onClick={() => changePoolOrder([])}>
          Kembalikan urutan awal
        </button>
      ) : null}

      {pools.some((pool) => pool.discipline === 'KYORUGI' && (pool.bracket?.rounds ?? 0) > 1) ? (
        <p style={{ color: 'var(--text-dim)' }}>
          Atlet Kyorugi mendapat jeda minimal {KYORUGI_REST_SLOTS} slot antar babak. Sisihkan waktu
          pertandingan untuk nomor kosong atau BYE dalam jeda.
        </p>
      ) : null}
      {restConflict ? (
        <div className="banner banner-conflict" role="alert">
          Ada nomor manual yang mengganggu urutan atau jeda Kyorugi. Periksa nomor sebelum pertandingan.
        </div>
      ) : null}

      {pools.some((pool) => pool.isWalkover) ? (
        <button
          type="button"
          className="btn"
          aria-pressed={includeByeNumbers}
          style={{ marginBottom: 16 }}
          onClick={() => {
            const applyView = (direction: HistoryDirection) => setByeNumbersByArena((current) => ({
              ...current,
              [arenaKey]: direction === 'UNDO' ? includeByeNumbers : !includeByeNumbers,
            }));
            applyView('REDO');
            recordHistory({ applyView });
          }}
        >
          Nomor otomatis kelas BYE {includeByeNumbers ? 'aktif' : 'nonaktif'}
        </button>
      ) : null}

      {allPools.some((pool) => pool.members.length === 0) ? (
        <button
          type="button"
          className="btn"
          aria-pressed={showEmptyPools}
          style={{ margin: '0 0 16px 8px' }}
          onClick={() =>
            setShowEmptyPoolsByArena((current) => ({ ...current, [arenaKey]: !showEmptyPools }))
          }
        >
          Pool kosong {showEmptyPools ? 'ditampilkan' : 'disembunyikan'}
        </button>
      ) : null}

      {!editable ? (
        <div className="banner banner-info">
          Revisi ini sudah tidak berstatus Draf, jadi pemindahan peserta dinonaktifkan (hanya baca). Nomor
          pertandingan masih bisa diubah kapan saja.
        </div>
      ) : null}

      {conflict ? <RevisionConflictBanner onReload={reload} /> : null}
      {banner ? (
        <div className="banner banner-conflict session-command-error" role="alert">
          <span>{banner}</span>
          <button className="btn" onClick={() => setBanner(null)}>
            Tutup
          </button>
        </div>
      ) : null}

      {visiblePools.map((pool) => {
        const dataProblem = hasPoolDataProblem(pool);
        const category = session.find((item) => item.category.category_id === pool.category.category_id)!;
        const activePosition = pools.findIndex((item) => item.poolUid === pool.poolUid);
        return (
          <section
            key={pool.poolUid}
            className={dataProblem ? 'session-pool-block session-pool-problem' : 'session-pool-block'}
            data-pool-dragging={draggedPoolUid === pool.poolUid || undefined}
            data-pool-drop={poolDropTarget?.uid === pool.poolUid ? poolDropTarget.side : undefined}
            onDragOver={(e) => {
              if (activePosition < 0 || !e.dataTransfer.types.includes(POOL_ORDER_DRAG_TYPE)) return;
              e.preventDefault();
              if (draggedPoolUid === pool.poolUid) return;
              e.dataTransfer.dropEffect = 'move';
              const side = poolDropSide(e);
              setPoolDropTarget((current) =>
                current?.uid === pool.poolUid && current.side === side ? current : { uid: pool.poolUid, side },
              );
            }}
            onDragLeave={(e) => {
              if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
              setPoolDropTarget((current) => (current?.uid === pool.poolUid ? null : current));
            }}
            onDrop={(e) => {
              const source = e.dataTransfer.getData(POOL_ORDER_DRAG_TYPE);
              if (!source) return;
              e.preventDefault();
              setDraggedPoolUid(null);
              setPoolDropTarget(null);
              reorderPool(source, pool.poolUid, poolDropSide(e));
            }}
          >
            <button
              type="button"
              className="btn"
              draggable={pool.members.length > 0}
              aria-label={`Seret untuk mengurutkan ${poolLabel(pool)}`}
              title="Seret untuk mengubah urutan pertandingan"
              onDragStart={(e) => {
                if (pool.members.length === 0) return;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData(POOL_ORDER_DRAG_TYPE, pool.poolUid);
                setDraggedPoolUid(pool.poolUid);
              }}
              onDragEnd={() => {
                setDraggedPoolUid(null);
                setPoolDropTarget(null);
              }}
              style={{ marginBottom: 8, cursor: 'grab' }}
            >
              {pool.members.length > 0 ? '⠿ ' : ''}{poolLabel(pool)}
              {pool.isWalkover ? ' · BYE' : ''}
              {pool.members.length > 1 && movedByeEntryIds(pool).length > 0 ? ' · BYE gabungan' : ''}
              {pool.members.length === 0 ? ' · kosong' : ` · ${activePosition + 1}`}
            </button>
            {dataProblem ? (
              <p className="bye-data-warning" role="alert">
                Data BYE pool ini tidak konsisten. Periksa peserta dan status BYE sebelum ekspor.
              </p>
            ) : null}
            {editable && movedByeEntryIds(pool).length > 0 && splitTargetsFor(pool).length > 0 ? (
              <button
                type="button"
                className="btn"
                style={{ margin: '0 0 8px 8px' }}
                onClick={() => setSplitByePoolUid(pool.poolUid)}
              >
                Pisahkan BYE gabungan
              </button>
            ) : null}
            <CategoryTable
              cat={{ ...category, pools: [pool] }}
              blockLabel={poolLabel(pool)}
              matchNumbers={matchNumbers}
              includeByeNumbers={includeByeNumbers}
              editable={editable && !mergeBusy && !addingPool}
              savingMatchId={savingMatchId}
              onMove={handleMove}
              onSetDisplayNo={handleSetDisplayNo}
              onSwapEntries={handleBracketDrop}
            />
          </section>
        );
      })}

      {mergeSource && mergeTarget ? (
        <div className="drawer-overlay">
          <section
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bye-merge-title"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setByeMerge(null);
            }}
          >
            <h2 id="bye-merge-title">
              {mergeTarget.isWalkover ? 'Gabungkan dua kelas BYE' : 'Pindahkan peserta BYE'}
            </h2>
            <p>
              {mergeTarget.members.length > 0 && mergeTarget.isWalkover
                ? `Pilih kelas yang dipertahankan untuk ${mergeSource.members[0]?.displayName} dan ${mergeTarget.members[0]?.displayName}.`
                : `Pindahkan ${mergeSource.members[0]?.displayName} ke ${poolLabel(mergeTarget)}? Pool itu akan berisi ${mergeTarget.members.length + 1} peserta.`}
            </p>
            <div className="grid">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => confirmByeMerge(mergeSource, mergeTarget)}
              >
                {mergeTarget.members.length > 0 && mergeTarget.isWalkover ? `Pertahankan ${poolLabel(mergeTarget)}` : 'Ya, pindahkan'}
              </button>
              {mergeTarget.members.length > 0 && mergeTarget.isWalkover ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => confirmByeMerge(mergeTarget, mergeSource)}
                >
                  Pertahankan {poolLabel(mergeSource)}
                </button>
              ) : null}
              {canChangeWeightClass(mergeSource.category, mergeTarget.category) && mergeSource.members[0] ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => changeWeightClass(mergeSource.members[0]!.entryId, mergeSource, mergeTarget)}
                >
                  Pindah kelas berat
                </button>
              ) : null}
              <button type="button" className="btn" autoFocus onClick={() => setByeMerge(null)}>
                Batal
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {splitSource && splitTargets.length > 0 ? (
        <div className="drawer-overlay">
          <section className="drawer" role="dialog" aria-modal="true" aria-labelledby="bye-split-title">
            <h2 id="bye-split-title">Pisahkan BYE gabungan</h2>
            <p>Pilih peserta dan pool BYE kosong untuk memisahkan kelas.</p>
            <div className="grid">
              {splitSource.members
                .filter((member) => movedByeEntryIds(splitSource).includes(member.entryId))
                .map((member) =>
                splitTargets.map((target) => (
                  <button
                    key={`${member.entryId}:${target.poolUid}`}
                    type="button"
                    className="btn"
                    disabled={mergeBusy || pending !== null}
                    onClick={() => splitByeEntry(member.entryId, target.poolUid)}
                  >
                    {member.displayName} ke {poolLabel(target)}
                    {splitSource.byeTransfers?.some(
                      (transfer) => transfer.entryId === member.entryId && transfer.originPoolUid === target.poolUid,
                    )
                      ? ' (pool asal)'
                      : ''}
                  </button>
                )),
              )}
              <button type="button" className="btn" onClick={() => setSplitByePoolUid(null)}>
                Batal
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {confirmReset ? (
        <div className="drawer-overlay">
          <section
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-draw-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !resetting) setConfirmReset(false);
            }}
          >
            <h2 id="reset-draw-title">Reset bagan ke hasil undian awal?</h2>
            <p>
              Seluruh revisi Draf ini akan dikembalikan ke hasil undian awal. Pool tambahan, perpindahan
              peserta, nomor manual, dan urutan pool akan kembali ke semula. Gunakan Undo untuk membatalkan reset.
            </p>
            <div className="grid">
              <button type="button" className="btn btn-primary" disabled={resetting} onClick={() => void resetDraw()}>
                {resetting ? 'Mereset…' : 'Reset bagan'}
              </button>
              <button type="button" className="btn" disabled={resetting} autoFocus onClick={() => setConfirmReset(false)}>
                Batal
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {pending ? (
        <ReasonPrompt
          verdict={pending.verdict}
          description={pending.description}
          busy={reasonBusy}
          onCancel={() => {
            setPending(null);
            setHistoryBusy(false);
          }}
          onConfirm={(reason) => {
            setReasonBusy(true);
            void withOutcomeHandling(pending.call, reason, pending.onApplied, pending.description).finally(
              () => setReasonBusy(false),
            );
          }}
        />
      ) : null}
    </main>
  );
}
