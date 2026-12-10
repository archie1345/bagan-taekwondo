'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { api } from '../lib/api';

// Keep the original FNV-1a seed so older draws can still be opened from the schedule.
function seedForSlot(tournamentId: string, dayNumber: number, arenaCode: string): string {
  const input = `${tournamentId}|D${dayNumber}|${arenaCode}`;
  const mask64 = (1n << 64n) - 1n;
  let hash = 14695981039346656037n;
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * 1099511628211n) & mask64;
  }
  return hash.toString();
}

export function ScheduleDrawActions({
  actorId,
  tournamentId,
  dayNumber,
  arenaCode,
  showOpen = false,
  canRedraw = true,
}: {
  actorId: string;
  tournamentId: string;
  dayNumber: number;
  arenaCode: string;
  showOpen?: boolean;
  canRedraw?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<'open' | 'redraw' | null>(null);
  const [error, setError] = useState('');
  const redrawSeed = useRef<string | null>(null);

  const open = async (redraw: boolean) => {
    setBusy(redraw ? 'redraw' : 'open');
    setError('');
    try {
      if (redraw) redrawSeed.current ??= String(crypto.getRandomValues(new BigUint64Array(1))[0]);
      const seed = (redraw ? redrawSeed.current : null) ?? seedForSlot(tournamentId, dayNumber, arenaCode);
      const { drawRunId } = await api.generateFromSchedule(actorId, tournamentId, {
        dayNumber,
        arenaCode,
        seed,
        ...(redraw ? { redraw: true } : {}),
      });
      redrawSeed.current = null;
      router.push(
        `/tournaments/${tournamentId}/draws/${drawRunId}?dayNumber=${dayNumber}&arenaCode=${encodeURIComponent(arenaCode)}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {showOpen ? (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy !== null}
          onClick={() => void open(false)}
        >
          {busy === 'open' ? 'Membuka…' : 'Lihat Bagan'}
        </button>
      ) : null}
      {canRedraw ? (
        <button type="button" className="btn" disabled={busy !== null} onClick={() => void open(true)}>
          {busy === 'redraw' ? 'Mengundi ulang…' : 'Undi Ulang Bagan'}
        </button>
      ) : null}
      {error ? (
        <span role="alert" style={{ color: 'var(--red)' }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
