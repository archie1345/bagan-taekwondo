import { describe, expect, it } from 'vitest';

import { resolveArenaMatchNumbers, resolveMatchNumbers } from './match-numbering.js';

describe('resolveMatchNumbers', () => {
  it('numbers a fresh draw sequentially in canonical order when nothing is manually set', () => {
    const result = resolveMatchNumbers([
      { id: 'b', displayNo: null, order: [0, 0, 1, 2] },
      { id: 'a', displayNo: null, order: [0, 0, 1, 1] },
      { id: 'c', displayNo: null, order: [0, 0, 2, 1] },
    ]);
    expect(result.get('a')).toBe(1);
    expect(result.get('b')).toBe(2);
    expect(result.get('c')).toBe(3);
  });

  it('keeps a manually-pinned number exactly where the team put it, and never reuses it for another match', () => {
    const result = resolveMatchNumbers([
      { id: 'a', displayNo: null, order: [0, 0, 1, 1] },
      { id: 'b', displayNo: 1, order: [0, 0, 1, 2] },
      { id: 'c', displayNo: null, order: [0, 0, 2, 1] },
    ]);
    expect(result.get('b')).toBe(1);
    // 1 is taken, so the next auto slot is 2, then 3 -- never a duplicate of the pinned 1.
    expect(result.get('a')).toBe(2);
    expect(result.get('c')).toBe(3);
  });

  it('recomputes automatic numbers around a gap left by a manual number placed later in reading order', () => {
    const result = resolveMatchNumbers([
      { id: 'a', displayNo: null, order: [0, 0, 1, 1] },
      { id: 'b', displayNo: null, order: [0, 0, 1, 2] },
      { id: 'c', displayNo: 1, order: [0, 0, 2, 1] },
    ]);
    // 'c' reads last but was pinned to 1, so the two unnumbered matches fill 2 and 3 in their order.
    expect(result.get('a')).toBe(2);
    expect(result.get('b')).toBe(3);
    expect(result.get('c')).toBe(1);
  });
});

it('numbers the last Kyorugi final consecutively and reports insufficient rest', () => {
  const matches = [
    { matchUid: 'played', status: 'PENDING', displayNo: null, round: 1, position: 1 },
    { matchUid: 'bye', status: 'WALKOVER', displayNo: null, round: 1, position: 2 },
    { matchUid: 'final', status: 'PENDING', displayNo: null, round: 2, position: 1 },
  ];
  const pool = { id: 'pool', discipline: 'KYORUGI', isWalkover: false, bracket: { matches } };
  const automatic = resolveArenaMatchNumbers([pool], true);
  expect([...automatic.numbers]).toEqual([
    ['played', 1],
    ['final', 2],
  ]);
  expect(automatic.restConflict).toBe(true);

  const fillerPools = ['a', 'b', 'c'].map((id) => ({
    ...pool,
    id,
    bracket: { matches: [{ ...matches[0]!, matchUid: id }] },
  }));
  const interleaved = resolveArenaMatchNumbers([pool, ...fillerPools], true);
  expect([...interleaved.numbers]).toEqual([
    ['played', 1],
    ['a', 2],
    ['b', 3],
    ['c', 4],
    ['final', 5],
  ]);
  expect(interleaved.restConflict).toBe(false);

  const pinned = resolveArenaMatchNumbers(
    [
      {
        ...pool,
        bracket: {
          matches: matches.map((match) => (match.round === 2 ? { ...match, displayNo: 3 } : match)),
        },
      },
    ],
    true,
  );
  expect(pinned.numbers.get('final')).toBe(3);
  expect(pinned.restConflict).toBe(true);
});

it('reserves a manually assigned BYE number when automatic BYE numbering is off', () => {
  const pools = [1, 2, 3].map((number) => ({
    id: `pool-${number}`,
    discipline: 'KYORUGI',
    isWalkover: number !== 3,
    bracket: {
      matches: [
        {
          matchUid: `match-${number}`,
          status: number === 3 ? 'PENDING' : 'WALKOVER',
          displayNo: number === 1 ? 1 : null,
          round: 1,
          position: 1,
        },
      ],
    },
  }));
  const manual = resolveArenaMatchNumbers(pools, false).numbers;
  expect(manual.get('pool-1')).toBe(1);
  expect(manual.has('pool-2')).toBe(false);
  expect(manual.get('match-3')).toBe(2);
});
