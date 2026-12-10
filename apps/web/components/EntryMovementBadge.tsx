import type { EntryMovement } from '../lib/api';

const labels: Record<EntryMovement, string> = {
  POOL_MOVE: 'Pindah pool',
  CLASS_CHANGE: 'Pindah kelas',
  BYE_MERGE: 'BYE pindahan',
  BYE_SPLIT: 'BYE dipisah',
  SWAP: 'Tukar posisi',
};

export function EntryMovementBadge({
  movement,
  transferredBye = false,
}: {
  movement?: EntryMovement;
  transferredBye?: boolean;
}) {
  const showBye = transferredBye || movement === 'BYE_MERGE';
  return (
    <>
      {showBye ? <span className="bye-transferred-mark">{labels.BYE_MERGE}</span> : null}
      {movement && movement !== 'BYE_MERGE' ? (
        <span className="entry-movement-mark">{labels[movement]}</span>
      ) : null}
    </>
  );
}
