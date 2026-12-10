'use client';

import { useParams } from 'next/navigation';

import { ScheduleDrawActions } from '../../../../components/ScheduleDrawActions';
import { api } from '../../../../lib/api';
import { useDevAuth } from '../../../../lib/dev-auth';
import { useApiSWR } from '../../../../lib/use-api-swr';

/** "2026-09-18" -> "Jumat, 18 September 2026" — the weekday is always computed from the stored
 * calendar date, never stored itself (see packages/intake/src/sps-workbook.ts). */
function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export default function JadwalPage() {
  const params = useParams<{ id: string }>();
  const auth = useDevAuth();

  const { data: slots, error } = useApiSWR(auth.actorId ? ['schedule', params.id, auth.actorId] : null, () =>
    api.scheduleSlots(auth.actorId, params.id),
  );
  const { data: tournament } = useApiSWR(
    auth.actorId && params.id ? ['tournament', params.id, auth.actorId] : null,
    () => api.tournament(auth.actorId, params.id),
  );

  if (error) {
    return (
      <main className="content state-empty">
        <p>Gagal memuat jadwal: {error.message}</p>
      </main>
    );
  }
  if (!slots) {
    return (
      <main className="content state-empty">
        <p>Memuat jadwal…</p>
      </main>
    );
  }
  if (slots.length === 0) {
    return (
      <main className="content state-empty">
        <p>Belum ada jadwal. Unggah SPS untuk memuat jadwal arena/hari.</p>
      </main>
    );
  }

  const byDay = new Map<number, typeof slots>();
  for (const s of slots) byDay.set(s.dayNumber, [...(byDay.get(s.dayNumber) ?? []), s]);

  return (
    <main className="content grid">
      <h1>Jadwal</h1>
      <p style={{ color: 'var(--text-dim)' }}>
        Pilih arena dan hari, lalu tekan Lihat Bagan. Masalah data peserta hanya menjadi peringatan (tetap
        diikutkan dalam bagan) dan bisa diperbaiki kapan saja di tab Peserta untuk mengacak ulang (remix).
      </p>
      {tournament && tournament.participantsNeedingReview > 0 ? (
        <div
          className="upload-note upload-note-warning"
          role="status"
          data-testid="jadwal-data-warning"
          style={{ margin: 0 }}
        >
          <strong>Peringatan masalah data:</strong> Terdapat {tournament.participantsNeedingReview} peserta
          dengan catatan data yang perlu ditinjau. Anda tetap bisa langsung memproses bagan sekarang — jika
          data peserta diubah nanti di halaman{' '}
          <a href={`/tournaments/${params.id}/peserta?review=NEEDS_REVIEW`}>Peserta</a>, bagan akan otomatis
          diacak ulang (remix) tanpa perlu unggah ulang.
        </div>
      ) : null}
      {[...byDay.entries()].map(([dayNumber, daySlots]) => (
        <section key={dayNumber} className="panel grid">
          <h2>
            DAY {dayNumber} · {formatDate(daySlots[0]?.date ?? '')}
          </h2>
          <table>
            <thead>
              <tr>
                <th>Arena</th>
                <th className="num">Jumlah Kategori</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {daySlots.map((s) => {
                const key = `${s.dayNumber}-${s.arenaCode}`;
                return (
                  <tr key={key}>
                    <td>Arena {s.arenaCode}</td>
                    <td className="num">{s.categoryCount}</td>
                    <td>
                      <ScheduleDrawActions
                        actorId={auth.actorId}
                        tournamentId={params.id}
                        dayNumber={s.dayNumber}
                        arenaCode={s.arenaCode}
                        showOpen
                        canRedraw={!!auth.role && auth.role !== 'VIEWER'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
    </main>
  );
}
