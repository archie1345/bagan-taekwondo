import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api, type SessionCategory } from '../../../../../lib/api';
import SesiPage from './page';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'tournament-1', revisionId: 'revision-1' }),
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams({ dayNumber: '2', arenaCode: 'A' }),
}));
vi.mock('../../../../../lib/dev-auth', () => ({
  useDevAuth: () => ({ actorId: 'officer', role: 'DRAWING_OFFICER' }),
}));
vi.mock('../../../../../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../../../lib/api')>();
  return {
    ...original,
    api: {
      ...original.api,
      revision: vi.fn(),
      session: vi.fn(),
      addPool: vi.fn(),
      resetDraw: vi.fn(),
      generateFromSchedule: vi.fn(),
      restoreEditorChange: vi.fn(),
      moveEntry: vi.fn(),
      setMatchDisplayNo: vi.fn(),
      requestExport: vi.fn(),
      getExport: vi.fn(() => new Promise(() => {})),
    },
  };
});

it('redraws the current arena and opens the new run without an upload', async () => {
  vi.mocked(api.revision).mockResolvedValue({ lifecycle: 'DRAFT', lock_version: 2 } as Awaited<
    ReturnType<typeof api.revision>
  >);
  vi.mocked(api.session).mockResolvedValue([byeCategory('KYORUGI')]);
  vi.mocked(api.generateFromSchedule)
    .mockRejectedValueOnce(new Error('Koneksi terputus'))
    .mockResolvedValueOnce({ drawRunId: 'new-run', status: 'QUEUED', matchedCategoryCount: 1 });
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <SesiPage />
    </SWRConfig>,
  );

  const redraw = await screen.findByRole('button', { name: 'Undi Ulang Bagan' });
  fireEvent.click(redraw);
  expect(await screen.findByRole('alert')).toHaveTextContent('Koneksi terputus');
  fireEvent.click(redraw);
  await waitFor(() =>
    expect(push).toHaveBeenCalledWith('/tournaments/tournament-1/draws/new-run?dayNumber=2&arenaCode=A'),
  );
  const [first, retry] = vi.mocked(api.generateFromSchedule).mock.calls;
  expect(first).toEqual([
    'officer',
    'tournament-1',
    { dayNumber: 2, arenaCode: 'A', seed: expect.stringMatching(/^\d+$/), redraw: true },
  ]);
  expect(retry).toEqual(first);
});

function byeCategory(discipline: 'KYORUGI' | 'POOMSAE', id: string = discipline): SessionCategory {
  const athlete = {
    entryId: id,
    externalRef: null,
    displayName: id,
    contingent: 'A',
    athletes: [],
  };
  return {
    category: {
      category_id: id,
      category_key: `T|DISCIPLINE=${discipline}`,
      stream: 'SEMI_PRESTASI',
      discipline,
      format: 'INDIVIDUAL',
      gender: 'MALE',
      movement: null,
    },
    pools: [
      {
        id,
        poolUid: id,
        ordinal: 1,
        isWalkover: true,
        explanation: [],
        members: [athlete],
        bracket: {
          id,
          size: 2,
          entries: 1,
          byes: 1,
          rounds: 1,
          slots: [
            { position: 1, entry_id: id, seed_no: null, bye_reason: null, entry: athlete },
            { position: 2, entry_id: null, seed_no: null, bye_reason: null, entry: null },
          ],
          matches: [
            {
              id,
              matchUid: id,
              status: 'WALKOVER',
              round: 1,
              position: 1,
              displayNo: null,
              resolvedDisplayNo: null,
              publicCode: null,
              feederA: { kind: 'slot', slot: 1 },
              feederB: { kind: 'slot', slot: 2 },
            },
          ],
        },
      },
    ],
  };
}

describe('arena BYE numbering', () => {
  beforeEach(() => localStorage.removeItem('bagantkd.pool-order.["revision-1","2","A"]'));

  it.each([false, true])('places new pools below their class with custom order %s', async (customOrder) => {
    vi.mocked(api.revision).mockResolvedValue({ lifecycle: 'DRAFT', lock_version: 2 } as Awaited<
      ReturnType<typeof api.revision>
    >);
    const original = byeCategory('KYORUGI');
    const category = { ...original, category: { ...original.category, supports_pools: true } };
    const nextClass = byeCategory('POOMSAE');
    if (customOrder) {
      localStorage.setItem('bagantkd.pool-order.["revision-1","2","A"]', '["KYORUGI","POOMSAE"]');
    }
    const emptyPool = {
      ...original.pools[0]!,
      id: 'new-pool',
      poolUid: 'new-pool',
      ordinal: 2,
      isWalkover: false,
      members: [],
      bracket: null,
    };
    vi.mocked(api.session).mockResolvedValueOnce([category, nextClass]).mockResolvedValue([
      { ...category, pools: [...category.pools, emptyPool] },
      nextClass,
    ]);
    vi.mocked(api.addPool).mockResolvedValue({ outcome: 'APPLIED' } as Awaited<ReturnType<typeof api.addPool>>);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah pool' }));
    expect(api.addPool).toHaveBeenCalledWith(
      'officer',
      'revision-1',
      expect.objectContaining({ categoryId: 'KYORUGI', expectedLockVersion: 2 }),
    );
    expect(await screen.findByText('Belum ada peserta')).toBeInTheDocument();
    const poolButtons = screen.getAllByRole('button', { name: /^Seret untuk mengurutkan/ });
    expect(poolButtons.map((button) => button.textContent)).toEqual([
      expect.stringContaining('Pool 1 · BYE'),
      expect.stringContaining('Pool 2 · kosong'),
      expect.stringContaining('Pool 1 · BYE'),
    ]);
  });

  it('switches the arena BYE numbers to manual inputs and exports with that setting', async () => {
    vi.mocked(api.revision).mockResolvedValue({ lifecycle: 'DRAFT', lock_version: 2 } as Awaited<
      ReturnType<typeof api.revision>
    >);
    const poomsae = byeCategory('POOMSAE');
    vi.mocked(api.session).mockResolvedValue([
      byeCategory('KYORUGI'),
      { ...poomsae, category: { ...poomsae.category, movement: 'Taegeuk 1' } },
    ]);
    vi.mocked(api.requestExport).mockResolvedValue({ id: 'export-1' } as Awaited<
      ReturnType<typeof api.requestExport>
    >);
    vi.mocked(api.setMatchDisplayNo).mockResolvedValue({ outcome: 'APPLIED' } as Awaited<
      ReturnType<typeof api.setMatchDisplayNo>
    >);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );

    const tabs = await screen.findAllByRole('tab', { name: 'Bracket' });
    expect(screen.getByRole('cell', { name: 'Taegeuk 1' })).toBeInTheDocument();
    tabs.forEach((tab) => fireEvent.click(tab));
    expect(screen.getByText('Taegeuk 1', { selector: '.bracket-name-gerakan' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('Nomor BYE').map((label) => label.textContent)).toEqual(['1', '2']);
    const blocks = screen.getAllByRole('button', { name: /Seret untuk mengurutkan/ });
    const blockLabels = blocks.map((button) => button.getAttribute('aria-label'));
    const [first, second] = blocks;
    const dragPoolToEdge = (source: HTMLElement, target: HTMLElement, side: 'before' | 'after') => {
      const type = 'application/x-bagantkd-pool-order';
      const drag = new Map<string, string>();
      const dataTransfer = {
        types: [type],
        setData: (format: string, value: string) => drag.set(format, value),
        getData: (format: string) => drag.get(format) ?? '',
      };
      const sourceBlock = source.closest('.session-pool-block')!;
      const targetBlock = target.closest('.session-pool-block')!;
      vi.spyOn(targetBlock, 'getBoundingClientRect').mockReturnValue({ top: 100, height: 200 } as DOMRect);
      const dragAtEdge = (name: string) =>
        Object.assign(
          new MouseEvent(name, { bubbles: true, cancelable: true, clientY: side === 'before' ? 104 : 296 }),
          { dataTransfer },
        );
      fireEvent.dragStart(source, { dataTransfer });
      expect(drag.get(type)).toBeTruthy();
      expect(sourceBlock).toHaveAttribute('data-pool-dragging');
      fireEvent(targetBlock, dragAtEdge('dragover'));
      expect(targetBlock).toHaveAttribute('data-pool-drop', side);
      fireEvent(targetBlock, dragAtEdge('drop'));
      expect(targetBlock).not.toHaveAttribute('data-pool-drop');
    };
    dragPoolToEdge(second!, first!, 'before');
    expect(localStorage.getItem('bagantkd.pool-order.["revision-1","2","A"]')).toBe('["POOMSAE","KYORUGI"]');
    expect(
      screen
        .getAllByRole('button', { name: /Seret untuk mengurutkan/ })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(blockLabels.reverse());
    dragPoolToEdge(first!, second!, 'after');
    expect(localStorage.getItem('bagantkd.pool-order.["revision-1","2","A"]')).toBe('["POOMSAE","KYORUGI"]');
    dragPoolToEdge(second!, first!, 'after');
    expect(localStorage.getItem('bagantkd.pool-order.["revision-1","2","A"]')).toBe('["KYORUGI","POOMSAE"]');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(localStorage.getItem('bagantkd.pool-order.["revision-1","2","A"]')).toBe('["POOMSAE","KYORUGI"]');
    const toggle = screen.getByRole('button', { name: /Nomor otomatis kelas BYE/ });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    const inputs = screen.getAllByRole('spinbutton', { name: 'Nomor BYE manual' });
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toHaveValue(null);
    fireEvent.change(inputs[0]!, { target: { value: '27' } });
    fireEvent.blur(inputs[0]!);
    await waitFor(() =>
      expect(api.setMatchDisplayNo).toHaveBeenCalledWith(
        'officer',
        'revision-1',
        expect.objectContaining({ matchId: 'POOMSAE', displayNo: 27, expectedLockVersion: 2 }),
      ),
    );

    const exportButton = screen.getByRole('button', { name: 'Buat Ekspor' });
    await waitFor(() => expect(exportButton).toBeEnabled());
    fireEvent.click(exportButton);
    await waitFor(() =>
      expect(api.requestExport).toHaveBeenCalledWith(
        'officer',
        'revision-1',
        expect.objectContaining({
          sessionOptions: {
            arena: { dayNumber: 2, arenaCode: 'A' },
            includeByeNumbers: false,
            poolOrder: ['POOMSAE', 'KYORUGI'],
          },
        }),
      ),
    );
  });

  it('confirms a dragged BYE before moving it and lets the operator choose which class to keep', async () => {
    const source = byeCategory('KYORUGI', 'Athlete A');
    const target = byeCategory('KYORUGI', 'Athlete B');
    const session = [
      source,
      {
        ...target,
        category: { ...target.category, category_key: 'T|DISCIPLINE=KYORUGI|WEIGHT_CLASS=-49' },
      },
    ];
    vi.mocked(api.session).mockResolvedValue(session);
    vi.mocked(api.moveEntry).mockResolvedValue({ outcome: 'APPLIED' } as Awaited<
      ReturnType<typeof api.moveEntry>
    >);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );
    const row = (await screen.findByRole('row', { name: /Athlete B/ })).closest('tbody')!;
    fireEvent.drop(row, { dataTransfer: { types: ['text/entry-id'], getData: () => 'Athlete A' } });
    let dialog = screen.getByRole('dialog', { name: 'Gabungkan dua kelas BYE' });
    expect(api.moveEntry).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    expect(api.moveEntry).not.toHaveBeenCalled();

    fireEvent.drop(row, { dataTransfer: { types: ['text/entry-id'], getData: () => 'Athlete A' } });
    dialog = screen.getByRole('dialog', { name: 'Gabungkan dua kelas BYE' });
    const keep = within(dialog).getAllByRole('button', { name: /Pertahankan/ });
    expect(keep).toHaveLength(2);
    fireEvent.click(keep[1]!);
    await waitFor(() =>
      expect(api.moveEntry).toHaveBeenCalledWith(
        'officer',
        'revision-1',
        expect.objectContaining({ entryId: 'Athlete B', toPoolUid: 'Athlete A', mergeBye: true }),
      ),
    );
  });

  it('marks a recorded BYE in a larger pool and drops it into the empty origin as a split', async () => {
    vi.mocked(api.moveEntry).mockClear();
    const origin = byeCategory('KYORUGI', 'Pindahan');
    const target = byeCategory('KYORUGI', 'Tetap');
    const sourcePool = origin.pools[0]!;
    const targetPool = target.pools[0]!;
    vi.mocked(api.session).mockResolvedValue([
      { ...origin, pools: [{ ...sourcePool, isWalkover: false, members: [], bracket: null }] },
      {
        ...target,
        pools: [
          {
            ...targetPool,
            isWalkover: false,
            members: [...targetPool.members, ...sourcePool.members, byeCategory('KYORUGI', 'Ketiga').pools[0]!.members[0]!],
            byeTransfers: [{ entryId: 'Pindahan', originPoolUid: sourcePool.poolUid }],
          },
        ],
      },
    ]);
    vi.mocked(api.moveEntry).mockResolvedValue({ outcome: 'APPLIED' } as Awaited<ReturnType<typeof api.moveEntry>>);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );
    const moved = await screen.findByRole('row', { name: /Pindahan/ });
    expect(within(moved).getByText('BYE pindahan')).toBeInTheDocument();
    expect(screen.getByText(/Data BYE pool ini tidak konsisten/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pisahkan BYE gabungan' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Pool kosong disembunyikan/ }));
    fireEvent.drop(screen.getByText('Belum ada peserta').closest('tbody')!, {
      dataTransfer: { types: ['text/entry-id'], getData: () => 'Pindahan' },
    });
    await waitFor(() =>
      expect(api.moveEntry).toHaveBeenCalledWith(
        'officer',
        'revision-1',
        expect.objectContaining({ entryId: 'Pindahan', toPoolUid: 'Pindahan', splitBye: true }),
      ),
    );
  });

  it('requires confirmation with an audit reason when dragging a participant to another weight class', async () => {
    const source = byeCategory('KYORUGI', 'Peserta');
    const target = byeCategory('KYORUGI', 'Tujuan');
    const sourcePool = source.pools[0]!;
    vi.mocked(api.session).mockResolvedValue([
      {
        category: { ...source.category, category_key: 'T|DISCIPLINE=KYORUGI|WEIGHT_CLASS=-45' },
        pools: [{
          ...sourcePool,
          isWalkover: false,
          members: [...sourcePool.members, byeCategory('KYORUGI', 'Rekan').pools[0]!.members[0]!],
        }],
      },
      { ...target, category: { ...target.category, category_key: 'T|DISCIPLINE=KYORUGI|WEIGHT_CLASS=-49' } },
    ]);
    vi.mocked(api.moveEntry)
      .mockClear()
      .mockResolvedValueOnce({
        outcome: 'REJECTED',
        rejectionCode: 'REASON_REQUIRED',
        verdict: { level: 'YELLOW', reasonRequired: true, softViolations: ['WEIGHT_CLASS_CHANGED'] },
        resultingRevisionId: null,
        commandRowId: 'class-change-rejected',
        replayed: false,
      })
      .mockResolvedValueOnce({ outcome: 'APPLIED' } as Awaited<ReturnType<typeof api.moveEntry>>);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );
    const targetRow = await screen.findByRole('row', { name: /Tujuan/ });
    fireEvent.drop(targetRow.closest('tbody')!, {
      dataTransfer: { types: ['text/entry-id'], getData: () => 'Peserta' },
    });
    const dialog = await screen.findByRole('dialog', { name: 'Alasan perubahan' });
    expect(within(dialog).getByRole('heading', { name: 'Pindah kelas berat' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Terapkan' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Alasan'), { target: { value: 'Hasil timbang ulang' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Terapkan' }));
    await waitFor(() => expect(api.moveEntry).toHaveBeenLastCalledWith(
      'officer',
      'revision-1',
      expect.objectContaining({
        entryId: 'Peserta',
        toPoolUid: 'Tujuan',
        changeWeightClass: true,
        reason: 'Hasil timbang ulang',
      }),
    ));
  });

  it('shows a persistent refusal when an upward pool drop exceeds the height limit', async () => {
    vi.mocked(api.revision).mockResolvedValue({ lifecycle: 'DRAFT', lock_version: 2 } as Awaited<
      ReturnType<typeof api.revision>
    >);
    const first = byeCategory('KYORUGI', 'Pool 1 athlete');
    const second = byeCategory('KYORUGI', 'Pool 2 athlete').pools[0]!;
    const teammate = byeCategory('KYORUGI', 'Teammate').pools[0]!.members[0]!;
    vi.mocked(api.session).mockResolvedValue([
      { ...first, pools: [first.pools[0]!, { ...second, ordinal: 2, isWalkover: false, members: [...second.members, teammate] }] },
    ]);
    vi.mocked(api.moveEntry).mockResolvedValueOnce({
      outcome: 'REJECTED',
      rejectionCode: 'HARD_CONSTRAINT_VIOLATED',
      verdict: { level: 'RED', hardViolations: ['MAX_TOLERANCE_EXCEEDED'] },
      resultingRevisionId: null,
      commandRowId: 'height-refusal',
      replayed: false,
    });
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );
    const destination = await screen.findByRole('row', { name: /Pool 1 athlete/ });
    fireEvent.drop(destination, { dataTransfer: { types: ['text/entry-id'], getData: () => 'Pool 2 athlete' } });
    const refusal = await screen.findByText(/selisih tinggi\/berat/);
    expect(refusal.closest('[role="alert"]')).toHaveClass('session-command-error');
  });
});
  it('asks for confirmation before resetting the draft and clears the saved order', async () => {
    const key = 'bagantkd.pool-order.["revision-1","2","A"]';
    localStorage.setItem(key, '["KYORUGI"]');
    vi.mocked(api.revision).mockResolvedValue({ lifecycle: 'DRAFT', lock_version: 2 } as Awaited<
      ReturnType<typeof api.revision>
    >);
    vi.mocked(api.session).mockResolvedValue([byeCategory('KYORUGI')]);
    vi.mocked(api.resetDraw).mockResolvedValue({ outcome: 'APPLIED', commandRowId: 'reset-1' } as Awaited<
      ReturnType<typeof api.resetDraw>
    >);
    vi.mocked(api.restoreEditorChange).mockResolvedValue({ outcome: 'APPLIED' } as Awaited<
      ReturnType<typeof api.restoreEditorChange>
    >);
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <SesiPage />
      </SWRConfig>,
    );
    const reset = await screen.findByRole('button', { name: 'Reset ke semula' });
    fireEvent.click(reset);
    const dialog = screen.getByRole('dialog', { name: /Reset bagan/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    expect(api.resetDraw).not.toHaveBeenCalled();
    fireEvent.click(reset);
    fireEvent.click(screen.getByRole('button', { name: 'Reset bagan' }));
    await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    expect(api.resetDraw).toHaveBeenCalledWith(
      'officer',
      'revision-1',
      expect.objectContaining({ expectedLockVersion: 2 }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(localStorage.getItem(key)).toBe('["KYORUGI"]'));
    expect(api.restoreEditorChange).toHaveBeenLastCalledWith(
      'officer',
      'revision-1',
      expect.objectContaining({ commandId: 'reset-1', direction: 'UNDO' }),
    );
    fireEvent.keyDown(document, { key: 'z', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    expect(api.restoreEditorChange).toHaveBeenLastCalledWith(
      'officer',
      'revision-1',
      expect.objectContaining({ commandId: 'reset-1', direction: 'REDO' }),
    );
  });

