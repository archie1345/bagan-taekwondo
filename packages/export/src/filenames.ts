/**
 * Stable, safe, sanitized filenames — never a participant NIK or other sensitive identifier.
 */
function filenameText(s: string): string {
  return s.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || 'X';
}

export function exportFilename(args: {
  readonly tournamentName: string;
  readonly dayNumber?: number;
  readonly arena?: string;
  readonly extension: 'pdf' | 'xlsx';
}): string {
  return `DAY ${args.dayNumber ?? 'ALL'}_ARENA ${filenameText(args.arena ?? 'ALL')}_KEJUARAAN ${filenameText(args.tournamentName)}.${args.extension}`;
}
