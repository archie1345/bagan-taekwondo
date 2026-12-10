'use client';

const POOL_ORDER_DRAG = 'application/x-bagantkd-pool-order';

export function ArenaPoolOrder({
  pools,
  onReorder,
  onReset,
}: {
  pools: readonly { poolUid: string; label: string; isWalkover: boolean }[];
  onReorder: (source: string, target: string) => void;
  onReset?: () => void;
}) {
  return (
    <details className="panel" style={{ marginBottom: 16 }}>
      <summary>Urutan pertandingan</summary>
      <p>
        Seret pool ke posisi baru atau gunakan tombol naik dan turun. Nomor otomatis dan urutan PDF mengikuti
        daftar ini.
      </p>
      <ol className="grid">
        {pools.map((pool, index) => (
          <li
            key={pool.poolUid}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData(POOL_ORDER_DRAG, pool.poolUid);
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(POOL_ORDER_DRAG)) e.preventDefault();
            }}
            onDrop={(e) => {
              const source = e.dataTransfer.getData(POOL_ORDER_DRAG);
              if (!source) return;
              e.preventDefault();
              onReorder(source, pool.poolUid);
            }}
          >
            {pool.label}
            {pool.isWalkover ? ' · BYE' : ''}{' '}
            <button
              type="button"
              className="btn"
              disabled={index === 0}
              aria-label={`Naikkan ${pool.label}`}
              onClick={() => onReorder(pool.poolUid, pools[index - 1]!.poolUid)}
            >
              Naik
            </button>{' '}
            <button
              type="button"
              className="btn"
              disabled={index === pools.length - 1}
              aria-label={`Turunkan ${pool.label}`}
              onClick={() => onReorder(pool.poolUid, pools[index + 1]!.poolUid)}
            >
              Turun
            </button>
          </li>
        ))}
      </ol>
      {onReset ? (
        <button type="button" className="btn" onClick={onReset}>
          Kembalikan urutan awal
        </button>
      ) : null}
    </details>
  );
}
