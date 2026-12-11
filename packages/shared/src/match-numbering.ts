/**
 * The printed match number the team sees ("No." on the web bracket, and the number printed on the
 * exported PDF) — always the SAME resolution in both places, since a number that doesn't match
 * between screen and paper is worse than no number at all.
 *
 * A number the team typed manually (`match.display_no`, presentation-only — see
 * packages/db/src/schema/draw.ts) is authoritative and never displaced. Every other match gets the
 * next unused positive integer, walked in the caller's own canonical reading order (category, then
 * pool, then round, then position) so a fresh draw with no manual numbers yet reads top-to-bottom as
 * 1, 2, 3, ... -- "auto-numbered until the team overrides it", not "blank until someone types
 * something". Recomputed fresh every time (never persisted), so if a pool's composition changes
 * (an entry moved or swapped, producing new match rows), the automatic numbers for every
 * still-unedited match simply recompute in the new order; only entries the team explicitly pinned a
 * number to stay exactly where they were pinned.
 */
export interface MatchNumberInput {
  readonly id: string;
  readonly displayNo: number | null;
  /** Canonical reading order key (e.g. [categoryIndex, poolOrdinal, round, position]) — smaller sorts first. */
  readonly order: readonly number[];
}

function compareOrder(a: readonly number[], b: readonly number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

export function resolveMatchNumbers(matches: readonly MatchNumberInput[]): ReadonlyMap<string, number> {
  const result = new Map<string, number>();
  const used = new Set<number>();
  for (const m of matches) {
    if (m.displayNo !== null) {
      result.set(m.id, m.displayNo);
      used.add(m.displayNo);
    }
  }
  const unnumbered = matches
    .filter((m) => m.displayNo === null)
    .sort((a, b) => compareOrder(a.order, b.order));
  let next = 1;
  for (const m of unnumbered) {
    while (used.has(next)) next += 1;
    result.set(m.id, next);
    used.add(next);
    next += 1;
  }
  return result;
}

/** Three slots between a played Kyorugi match and the next match for its winner. */
export const KYORUGI_REST_SLOTS = 3;
const KYORUGI_ROUND_GAP = KYORUGI_REST_SLOTS + 1;

/** Keep unsorted or newly created pools in their original order after the explicitly sorted pools. */
export function orderArenaPools<T extends { readonly poolUid: string }>(
  pools: readonly T[],
  poolOrder: readonly string[] = [],
): readonly T[] {
  if (poolOrder.length === 0) return pools;
  const rank = new Map(poolOrder.map((uid, index) => [uid, index]));
  return [...pools].sort((a, b) => (rank.get(a.poolUid) ?? rank.size) - (rank.get(b.poolUid) ?? rank.size));
}

interface ArenaMatch {
  readonly id: string;
  readonly displayNo: number | null;
  readonly feeders: readonly string[];
}

/** Pools are passed in arena order. Internal BYEs require no rest because nobody competed. */
export function resolveArenaMatchNumbers(
  pools: readonly {
    readonly id: string;
    readonly discipline: string;
    readonly isWalkover: boolean;
    readonly bracket: {
      readonly matches: readonly {
        readonly matchUid: string;
        readonly status: string;
        readonly displayNo: number | null;
        readonly round: number;
        readonly position: number;
      }[];
    } | null;
  }[],
  includeByeNumbers: boolean,
): { readonly numbers: ReadonlyMap<string, number>; readonly restConflict: boolean } {
  const entries = pools.flatMap((pool): ArenaMatch[] => {
    if (pool.isWalkover) {
      const displayNo = pool.bracket?.matches[0]?.displayNo ?? null;
      return includeByeNumbers || displayNo !== null ? [{ id: pool.id, displayNo, feeders: [] }] : [];
    }
    const played = (pool.bracket?.matches ?? [])
      .filter((match) => match.status !== 'WALKOVER')
      .sort((a, b) => a.round - b.round || a.position - b.position);
    const byPosition = new Map(played.map((match) => [`${match.round}/${match.position}`, match.matchUid]));
    return played.map((match) => ({
      id: match.matchUid,
      displayNo: match.displayNo,
      feeders:
        pool.discipline === 'KYORUGI' && match.round > 1
          ? [2 * match.position - 1, 2 * match.position].flatMap((position) => {
              const uid = byPosition.get(`${match.round - 1}/${position}`);
              return uid ? [uid] : [];
            })
          : [],
    }));
  });
  if (entries.every((entry) => entry.feeders.length === 0)) {
    return {
      numbers: resolveMatchNumbers(entries.map((entry, index) => ({ ...entry, order: [index] }))),
      restConflict: false,
    };
  }
  const numbers = new Map<string, number>();
  const used = new Set<number>();
  const latest = new Map<string, number>();
  // Work backwards from manual numbers so an automatic feeder can be placed in time for its final.
  for (const entry of [...entries].reverse()) {
    if (entry.displayNo !== null) {
      numbers.set(entry.id, entry.displayNo);
      used.add(entry.displayNo);
    }
    const deadline = Math.min(entry.displayNo ?? Infinity, latest.get(entry.id) ?? Infinity);
    if (deadline === Infinity) continue;
    for (const feeder of entry.feeders)
      latest.set(feeder, Math.min(latest.get(feeder) ?? Infinity, deadline - KYORUGI_ROUND_GAP));
  }
  const pending = entries.filter((entry) => entry.displayNo === null);
  const earliest = (entry: ArenaMatch) =>
    Math.max(1, ...entry.feeders.map((feeder) => (numbers.get(feeder) ?? Infinity) + KYORUGI_ROUND_GAP));
  let slot = 1;
  while (pending.length > 0) {
    while (used.has(slot)) slot += 1;
    let readyIndex = -1;
    let fallbackIndex = -1;
    let fallbackSlot = Infinity;
    for (const [index, entry] of pending.entries()) {
      const available = earliest(entry);
      if (available < fallbackSlot) {
        fallbackSlot = available;
        fallbackIndex = index;
      }
      if (available > slot) continue;
      const current = pending[readyIndex];
      if (
        !current ||
        (latest.get(entry.id) ?? Infinity) < (latest.get(current.id) ?? Infinity) ||
        ((latest.get(entry.id) ?? Infinity) === (latest.get(current.id) ?? Infinity) &&
          entry.feeders.length > 0 &&
          current.feeders.length === 0)
      ) {
        readyIndex = index;
      }
    }
    // Keep numbering consecutive when the only remaining matches need more rest.
    const [entry] = pending.splice(readyIndex < 0 ? fallbackIndex : readyIndex, 1);
    if (entry) numbers.set(entry.id, slot);
    slot += 1;
  }
  const restConflict = entries.some((entry) => (numbers.get(entry.id) ?? Infinity) < earliest(entry));
  return { numbers, restConflict };
}
