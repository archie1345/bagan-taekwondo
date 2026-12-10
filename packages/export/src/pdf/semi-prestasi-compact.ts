import { KYORUGI_REST_SLOTS, orderArenaPools, resolveArenaMatchNumbers } from '@bagantkd/shared';

import type { ExportAthleteDisplay, ExportCategory, ExportEntry, ExportModel, ExportPool } from '../model.js';
import {
  ageDivisionCodeLabel,
  beltDisplay,
  disciplineLabel,
  formatHeightCm,
  formatLabel,
  formatOperatorCategoryTitle,
  formatWeightKg,
  genderLongLabel,
  humanizeCode,
  MISSING_VALUE,
  participantCountLabel,
  poolLabel,
  qualitySummaryLabel,
  readinessLabel,
  revisionLifecycleLabel,
  streamLabel,
  SEMI_PRESTASI_COMPACT_LABEL as L,
} from '../presentation.js';
import { categoriesForSlot, type ScheduleSlot } from '../schedule.js';
import { selectSemiPrestasiCategories } from '../semi-prestasi.js';
import {
  compactBracketFits,
  documentMatchNumbers,
  renderCompactBracketSvg,
  renderLoneEntrySvg,
} from './compact-bracket-svg.js';
import {
  esc,
  footerTemplate,
  headerTemplate,
  modeLabel,
  PDF_BASE_CSS,
  watermarkHtml,
  type RenderOptions,
} from './layout.js';

type ExportMode = RenderOptions['mode'];
import { renderHtmlToPdf } from './render.js';

/**
 * AUD-012 — the compact semi-prestasi tournament-desk sheet, the PRIMARY operational document for
 * semi-prestasi. A dense, print-first document for the drawing committee, complaint review and the
 * tournament desk: one card per pool (participants with belt/height/weight/contingent + a small
 * bracket with printed match codes). Rendering only — every value is read from the canonical
 * `ExportModel` exactly as Phase 3/4 persisted it; nothing here draws, seeds, pools or re-checks
 * quality, and a value that is not persisted prints as "—", never a guess. There is no NIK anywhere
 * in the model, hence none here. Detailed engine reason codes belong in the audit-oriented
 * `CATEGORY_DRAW` document (category-draw.ts), never here — this sheet only ever shows a plain
 * "data belum lengkap" gap note, never a POOL_* code (PDF Presentation Remediation).
 *
 * Landscape, one pool per row, full page content width (table refinement — layout correction): every
 * pool card spans the full width of the page rather than sharing a 2-column grid, with the
 * participant table on the left and a substantially larger, easier-to-read bracket on the right.
 * A pool's row height is whatever its own content needs (a 2-person pool is naturally shorter than
 * a 4-person one) — never artificially stretched. This trades page density for readability: a large
 * category simply spans more pages, which is the accepted, intended outcome.
 */

/** Bracket drawing area (CSS px, ~ the row's bracket-column width) — one size for every pool now that
 * every row is full width; the physical container width (not this nominal size) is what makes the
 * bracket look larger on the page, since the SVG always scales to fill its container. */
const POOL_BRACKET_AREA = { width: 640, leafWidth: 130, nameChars: 30 } as const;

/** FINAL/OFFICIAL: the bracket IS the participant list (name + contingent on each leaf), so it spans the
 * whole card width -- nominal 1000 user units, scaled to 100% of the container by the SVG viewBox. */
const OFFICIAL_BRACKET_AREA = { width: 1500, leafWidth: 1000, nameChars: 50, integrated: true } as const;

/**
 * A pool whose table is roughly a page tall (>= ~30 participants) may fragment across pages; keeping it in
 * one piece would push it to a fresh page and leave the category heading stranded on a blank one.
 */
const TALL_CARD_MIN_LINES = 60;

const COMPACT_CSS = `
  body { font-size: 10pt; line-height: 1.25; }
  .doc-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 6mm;
    border-bottom: 0.8pt solid #111; padding-bottom: 1.5mm; margin-bottom: 2.5mm; }
  .doc-head h1 { font-size: 14.5pt; margin: 0; }
  .doc-head .doc-kicker { margin-bottom: 0.5mm; }
  .doc-category { font-size: 10pt; font-weight: 600; color: #222; margin-top: 0.5mm; }
  .doc-meta { font-size: 9pt; color: #333; text-align: right; line-height: 1.35; }
  .doc-mode { font-weight: 700; }
  .quality-line { font-size: 9pt; color: #7a4b00; margin: 0 0 2mm; }
  /* A plain heading (no boxed/backgrounded banner) before a category's pools -- only shown for a
     REVISION-scope document with more than one category; a CATEGORY-scoped export already shows its
     one category's title in the main doc header (docHeader()), so it is never repeated here. */
  .cat-heading { font-size: 11pt; font-weight: 700; margin: 4mm 0 2mm; page-break-after: avoid; }
  .cat-info { font-size: 9pt; color: #333; margin: -1.5mm 0 2mm; }
  .card { border: 0.5pt solid #555; break-inside: avoid; page-break-inside: avoid; overflow: hidden;
    margin-bottom: 2.5mm; }
  .card.tall { break-inside: auto; page-break-inside: auto; }
  /* FINAL/OFFICIAL: a continuous list, not a boxed table per pool (structural reference: the legacy
     manually-produced bracket sheet) -- pools/brackets are separated by plain whitespace only, no
     border, no rule line and no "Pool N"/peserta-count heading (poolCard() renders no card-head at
     all for OFFICIAL). */
  .card.official { border: none; margin-bottom: 2mm; }
  /* Left padding matches the table's own first-cell inset (0.3pt border + 1mm padding) so "Pool N"
     starts flush with the "No" column below it, instead of noticeably further right (visual polish). */
  .card-head { background: #fff; border-bottom: 0.5pt solid #555; padding: 1mm 2mm 1mm 1.1mm; }
  .card-head .row { display: flex; justify-content: space-between; align-items: center; gap: 2mm; }
  .pool-no { font-size: 10pt; font-weight: 700; }
  .pool-flag { font-size: 8.5pt; font-weight: 700; color: #a33; margin-left: 1.5mm; }
  .card-count { font-size: 9pt; color: #333; white-space: nowrap; }
  /* One pool per row, spanning the full page width (table refinement -- layout correction): the
     participant table gets a modest, fixed share and the bracket -- now substantially larger since
     its container is the full page width, not half of a 2-column grid -- gets the rest. */
  /* Vertically centered (visual polish pass): the participant table is usually the taller of the
     two (multi-row roster vs. a compact diagram), so a top-aligned bracket used to sit flush with
     the table's first row, leaving blank space below it instead of being centered in the row. */
  .card-body { padding: 0; display: flex; gap: 4mm; align-items: center; }
  .card-body .col-table { width: 42%; flex: none; min-width: 0; }
  .card-body .col-bracket { flex: 1; min-width: 0; }
  table.pt { margin: 0; width: 100%; table-layout: fixed; }
  /* Header and body share the same font size/padding (visual polish pass) -- only the background and
     weight distinguish the header row now, instead of a visibly smaller, more cramped header. */
  table.pt th, table.pt td { font-size: 9.5pt; padding: 0.3mm 1mm; border: 0.3pt solid #bbb; line-height: 1.15; }
  table.pt th { background: #e8e8e8; white-space: nowrap; }
  table.pt th.wrap-ok { white-space: normal; }
  table.pt tr { break-inside: avoid; page-break-inside: avoid; }
  table.pt td.num, table.pt th.num { text-align: center; }
  /* Peserta/Kontingen/Sabuk are visually clamped to 2 lines (with an ellipsis) so one very long value
     never stretches a whole pool card -- the full text still round-trips through this same HTML,
     unclamped, to POOL_SHEET/XLSX/the DOM itself; only how this document paints it is bounded
     (table refinement pass, items 3-5). Each is its own td (never nested/stacked with another
     field) so a print operator can scan participant, contingent and belt independently -- the clamp
     itself lives on a div INSIDE the cell, never on the td itself, since the -webkit-box display it
     needs overrides a table cell's own table-cell display and desynchronizes it from the row height. */
  table.pt .clamp2 { overflow-wrap: break-word; display: -webkit-box; -webkit-box-orient: vertical;
    -webkit-line-clamp: 2; overflow: hidden; }
  table.pt .nm { font-weight: 600; }
  table.pt .ct { font-size: 8.5pt; color: #333; }
  table.pt .na { color: #666; }
  .col-bracket, .bk { padding: 0.5mm 1.2mm 0.3mm; }
  .bk-note { font-size: 8.5pt; color: #555; font-style: italic; padding: 0.8mm 1.5mm; }
  /* FINAL/OFFICIAL: no participant table, the bracket spans the full card width. */
  .card-body.official { display: block; }
  /* Right padding 0 (structural reference): the bracket's final stub line reaches the SVG's own full
     width (compact-bracket-svg.ts), so it must reach the card's own right edge too, to line up with
     the page-number footer, which is inset to the same body-content right margin. */
  .card-body.official .col-bracket { padding: 1.5mm 0 1mm 2mm; }
  .pl { padding: 1mm 2mm; }
  .pl-row { display: flex; gap: 4mm; align-items: baseline; padding: 0.3mm 0; }
  .pl-row .nm { font-size: 10pt; font-weight: 700; }
  .pl-row .ct { font-size: 9.5pt; color: #444; }
  /* A lone walkover entry's own line-and-number, in the same solid dark line and bold number style
     as every real match (compact-bracket-svg.ts's INTEGRATED_STROKE) -- so it reads as "this is the
     bracket, just with nobody to pair against" rather than a missing/broken diagram. */
  .bk-walkover { display: flex; align-items: center; gap: 2mm; padding: 1mm 2mm 0; }
  .bk-walkover-line { flex: 1; border-top: 1.1pt solid #222; }
  .bk-walkover-no { font-size: 9pt; font-weight: 700; color: #222; }
  .card-foot { border-top: 0.3pt solid #bbb; padding: 0.5mm 1.5mm; font-size: 8.5pt; color: #7a4b00; line-height: 1.25; }
  .card-foot .code-tag { font-size: 7.5pt; color: #8a7a60; }
  .card-foot .gap { color: #555; }
`;

const NUMBER_COL = '5.5mm';
/** Percentages of the whole table (not the remainder). Kontingen is bounded narrower than Peserta,
 * which is left as the sole unset column and so takes whatever remains -- the widest textual
 * column, as required. Belt was widened once already to stop "Kuning Strip Hijau" wrapping to a
 * second line, then reported as now leaving visible blank space -- trimmed back down to the
 * narrowest width that still keeps that same longest compound color on one line. Height/weight
 * shrank once their headers took the unit ("TB (cm)"/"BB (kg)", see HEIGHT_HEADER/WEIGHT_HEADER
 * below) and their cell values dropped the per-value unit suffix -- "146,4"/"34,75" needs far less
 * room than "146,4 cm"/"34,75 kg" did. */
const BELT_COL = '22%';
const CONTINGENT_COL = '19%';
const HEIGHT_COL = '10%';
const WEIGHT_COL = '10%';
/** Short, unit-bearing headers (visual polish pass) -- the unit now lives in the header once instead
 * of being repeated in every cell value, freeing width previously spent on "Tinggi Badan"/"Berat
 * Badan" plus a per-value " cm"/" kg" suffix. Local to this sheet only: POOL_SHEET (pool-sheet.ts)
 * keeps the full-word `L.heightCm`/`L.weightKg` headers and per-value units, since it isn't under
 * the same per-pool-card width pressure. */
const HEIGHT_HEADER = 'TB (cm)';
const WEIGHT_HEADER = 'BB (kg)';

interface BracketArea {
  readonly width: number;
  readonly leafWidth: number;
  readonly nameChars: number;
  readonly integrated?: boolean;
}

/** Slot number a participant sits on within the pool's bracket (the same "Posisi" the pool sheet prints), else 1-based order. */
function positionOf(pool: ExportPool, entry: ExportEntry, index: number): number {
  const slot = pool.bracket?.slots.find((s) => s.entry?.id === entry.id);
  return slot ? slot.position + 1 : index + 1;
}

/** One value per athlete of the entry ("—" for each absent one); a pair/team entry stacks one line per athlete. */
function perAthlete(e: ExportEntry, pick: (a: ExportEntry['athletes'][number]) => string): string[] {
  return e.athletes.length === 0 ? [MISSING_VALUE] : e.athletes.map(pick);
}

function valueCell(values: readonly string[]): string {
  const absent = values.every((v) => v === MISSING_VALUE);
  return `<td class="num${absent ? ' na' : ''}">${values.map(esc).join('<br>')}</td>`;
}

/** Same per-athlete stacking as `valueCell`, but each value gets its own 2-line clamp box — used for
 * the belt column, where a two/three-word color name (never the participant/contingent columns'
 * business) must never grow to a third line even for a pair/team entry's several stacked athletes.
 * Left-aligned like Peserta/Kontingen, not centered like the numeric columns (visual polish pass):
 * a belt color is a text value, not a number, so it follows the text-column convention. */
function beltCell(values: readonly string[]): string {
  const absent = values.every((v) => v === MISSING_VALUE);
  return `<td${absent ? ' class="na"' : ''}>${values.map((v) => `<div class="clamp2">${esc(v)}</div>`).join('')}</td>`;
}

/**
 * Belt/height/weight are drawing inputs, not opponent-facing information (PDF Presentation
 * Remediation, official privacy): OFFICIAL is the document distributed to contingents/opponents, so
 * those three columns are omitted entirely there. PREVIEW keeps them -- panitia still needs them to
 * review grouping quality before publishing. This is presentation-only: nothing is removed from
 * `ExportModel`, only what this one renderer paints for OFFICIAL mode.
 */
function participantRow(
  pool: ExportPool,
  e: ExportEntry,
  index: number,
  mode: ExportMode,
  movement?: string,
): string {
  const measurementCells =
    mode === 'OFFICIAL'
      ? ''
      : `${beltCell(perAthlete(e, (a) => beltDisplay(a.beltCode, a.beltLabel)))}${valueCell(perAthlete(e, (a) => formatHeightCm(a.heightMm)))}${valueCell(perAthlete(e, (a) => formatWeightKg(a.weightG)))}`;
  return `<tr>
    <td class="num">${positionOf(pool, e, index)}</td>
    <td><div class="nm clamp2">${esc(e.displayName)}</div></td>
    ${movement === undefined ? '' : `<td>${esc(movement)}</td>`}
    <td><div class="ct clamp2">${e.contingent ? esc(e.contingent) : MISSING_VALUE}</div></td>
    ${measurementCells}
  </tr>`;
}

function participantTable(pool: ExportPool, mode: ExportMode, movement?: string): string {
  const rows = pool.members.map((e, i) => participantRow(pool, e, i, mode, movement)).join('');
  const official = mode === 'OFFICIAL';
  const measurementCols = official
    ? ''
    : `<col style="width:${BELT_COL}"><col style="width:${HEIGHT_COL}"><col style="width:${WEIGHT_COL}">`;
  const measurementHeaders = official
    ? ''
    : `<th>${esc(L.belt)}</th><th class="num">${esc(HEIGHT_HEADER)}</th><th class="num">${esc(WEIGHT_HEADER)}</th>`;
  const colCount = (official ? 3 : 6) + (movement === undefined ? 0 : 1);
  const movementCol = movement === undefined ? '' : '<col style="width:17mm">';
  const movementHeader = movement === undefined ? '' : `<th>${esc(L.movement)}</th>`;
  return `<table class="pt">
    <colgroup><col style="width:${NUMBER_COL}"><col>${movementCol}<col style="width:${CONTINGENT_COL}">${measurementCols}</colgroup>
    <thead><tr><th class="num">${esc(L.number)}</th><th>${esc(L.participant)}</th>${movementHeader}<th>${esc(L.contingent)}</th>${measurementHeaders}</tr></thead>
    <tbody>${rows || `<tr><td colspan="${colCount}">${esc(L.noParticipants)}</td></tr>`}</tbody>
  </table>`;
}

function poolMovementLabel(category: ExportCategory, pool: ExportPool): string | undefined {
  if (category.discipline !== 'POOMSAE') return undefined;
  const movement = pool.movement ?? category.movement;
  return movement ? humanizeCode(movement) : MISSING_VALUE;
}

/** Official leaf columns share the same division and classification across a pool. */
function officialColumns(category: ExportCategory, pool: ExportPool) {
  // Same source the category heading itself uses (formatOperatorCategoryTitle): ageDivisionLabel when
  // present, else the raw code -- so a leaf's "division" column can never say something different
  // from the category heading shown just above it.
  const division =
    category.ageDivisionLabel ??
    (category.ageDivisionCode ? ageDivisionCodeLabel(category.ageDivisionCode) : '');
  const movement = poolMovementLabel(category, pool);
  return {
    genderLabel: genderLongLabel(category.gender),
    divisionLabel: division.toUpperCase(),
    weightClassLabel: category.discipline === 'POOMSAE' ? category.format : (category.weightClassCode ?? ''),
    ...(movement === undefined ? {} : { movementLabel: movement }),
    idByEntryId: new Map(pool.members.map((e) => [e.id, e.externalRef ?? ''])),
  };
}

/** FINAL/OFFICIAL only: a pool with no drawable bracket (a lone walkover participant, or a bracket too
 * large for the card) would otherwise lose its participants entirely now that no table exists, so
 * they are listed here -- name and contingent only, each participant once. */
function participantList(pool: ExportPool, movement?: string): string {
  const rows = pool.members
    .map(
      (e) =>
        `<div class="pl-row"><span class="nm">${esc(e.displayName)}</span>${movement === undefined ? '' : `<span>${esc(movement)}</span>`}<span class="ct">${e.contingent ? esc(e.contingent) : MISSING_VALUE}</span></div>`,
    )
    .join('');
  return `<div class="pl">${rows || esc(L.noParticipants)}</div>`;
}

function bracketHtml(
  category: ExportCategory,
  pool: ExportPool,
  area: BracketArea,
  official: boolean,
  matchNumbers: ReadonlyMap<string, number>,
  arenaNumbering: boolean,
): string {
  const bracket = pool.bracket;
  // A genuine walkover (no bracket at all) still gets the pool's own assigned number here (see
  // `documentMatchNumbers`, keyed by pool.id for exactly this case) -- matching the committee's own
  // SPS sheet, which writes a sequence number next to a lone entry too. A bracket merely too large
  // for this card takes no number (deferred to the full-size bracket sheet instead).
  const fallback = (note: string, poolNumber?: number): string => {
    if (!official)
      return arenaNumbering && poolNumber != null
        ? `<div class="bk-note">Nomor BYE: ${poolNumber}</div>`
        : `<div class="bk-note">${esc(note)}</div>`;
    // A genuinely solo entry (no bracket persisted at all) is drawn with the same leaf-column layout
    // and line-to-number language as every real match, not a plain name/contingent line -- see
    // `renderLoneEntrySvg`. Only reachable when the pool really has exactly one member; any other
    // no-bracket shape (never expected in practice) keeps the plain participant list as a safe fallback.
    const soleMember = pool.members.length === 1 ? pool.members[0] : undefined;
    if (soleMember) {
      const svg = renderLoneEntrySvg(soleMember, officialColumns(category, pool), area, poolNumber);
      return `<div class="bk">${svg}</div>`;
    }
    const stub =
      poolNumber != null
        ? `<div class="bk-walkover"><div class="bk-walkover-line"></div><div class="bk-walkover-no">${poolNumber}</div></div>`
        : '';
    return `${participantList(pool, poolMovementLabel(category, pool))}${stub}`;
  };
  if (!bracket || bracket.matches.length === 0) return fallback(L.noBracket, matchNumbers.get(pool.id));
  if (!compactBracketFits(bracket)) return fallback(L.bracketTooLarge);
  const svg = renderCompactBracketSvg(bracket, {
    ...area,
    matchNumbers,
    poolId: pool.id,
    arenaNumbering,
    ...(official ? { columns: officialColumns(category, pool) } : {}),
  });
  // A bracket that exists but draws nothing (a single entry persisted as a size-2 bracket with one
  // WALKOVER match, e.g. a lone entry with a bye) still gets its own line-and-number here, same as
  // the no-bracket-at-all case above and the same pool.id key `documentMatchNumbers` assigned it.
  return svg ? `<div class="bk">${svg}</div>` : fallback(L.noBracket, matchNumbers.get(pool.id));
}

/** Which of the printed values are absent for at least one participant — a plain "what is not on file"
 * note. OFFICIAL doesn't print belt/height/weight at all, so flagging a gap in a column the reader
 * can't even see would be confusing; only checked for PREVIEW. */
function missingFields(pool: ExportPool, mode: ExportMode): string[] {
  if (mode === 'OFFICIAL') return [];
  const athletes = pool.members.flatMap((e): (ExportAthleteDisplay | null)[] =>
    e.athletes.length > 0 ? [...e.athletes] : [null],
  );
  const out: string[] = [];
  if (athletes.some((a) => a === null || !a.beltCode)) out.push('sabuk');
  if (athletes.some((a) => a === null || a.heightMm === null)) out.push('tinggi badan');
  if (athletes.some((a) => a === null || a.weightG === null)) out.push('berat badan');
  return out;
}

/**
 * Operational footer: a plain "data not on file" note only — never an engine reason code
 * (POOL_SIZE_PREFERENCE, POOL_RANGE, POOL_CONTINGENT_MIX, ...). Those explanations are not deleted;
 * they remain exactly as persisted in `pool.warnings` and are shown, in full, by the audit-oriented
 * `CATEGORY_DRAW` document (category-draw.ts) instead.
 */
function cardFooter(pool: ExportPool, mode: ExportMode): string {
  const gaps = missingFields(pool, mode);
  return gaps.length > 0
    ? `<div class="card-foot"><span class="gap">${esc(L.incompleteData)}: ${esc(gaps.join(', '))}.</span></div>`
    : '';
}

/**
 * FINAL/OFFICIAL (structural reference: the legacy manually-produced bracket sheet): no "Pool N"
 * label, no peserta count, no bracket-size wording, no walkover flag -- pools are separated by
 * whitespace only. That per-pool metadata was operational chrome for the drawing committee's own
 * working copy. Poomsae pools show their assigned movement beside the bracket. PREVIEW keeps the full
 * "Pool N · N peserta · Bagan N slot · ..." header row and the walkover flag.
 */
function poolCard(
  category: ExportCategory,
  pool: ExportPool,
  mode: ExportMode,
  matchNumbers: ReadonlyMap<string, number>,
  arenaNumbering: boolean,
): string {
  const isPoomsae = category.discipline === 'POOMSAE';
  const tableLines = pool.members.reduce((n, e) => n + Math.max(2, e.athletes.length), 0);
  const tall = tableLines > TALL_CARD_MIN_LINES;
  const official = mode === 'OFFICIAL';
  const movementLabel = poolMovementLabel(category, pool);
  if (official) {
    const body = `<div class="card-body official"><div class="col-bracket">${bracketHtml(category, pool, OFFICIAL_BRACKET_AREA, true, matchNumbers, arenaNumbering)}</div></div>`;
    return `<div class="card official">${body}${cardFooter(pool, mode)}</div>`;
  }
  // The bye count is deliberately never mentioned here (PDF Presentation Remediation, official
  // bracket structure): a WALKOVER pairing is never drawn in the bracket itself either (the
  // advancing participant's line simply runs straight to the match it actually plays), so a "1 BYE"
  // text mention right next to a diagram that shows no such thing would be a confusing leftover.
  const bracketBits = pool.bracket ? ` &middot; Bagan ${pool.bracket.size} slot` : '';
  const poomsaeBits = isPoomsae ? ` &middot; ${esc(L.format)}: ${esc(formatLabel(category.format))}` : '';
  // One pool per row, full page width (layout correction): table on the left, bracket on the right.
  // A pool's row is only as tall as its own content -- never stretched to fill the page.
  const body = `<div class="card-body"><div class="col-table">${participantTable(pool, mode, movementLabel)}</div><div class="col-bracket">${bracketHtml(category, pool, POOL_BRACKET_AREA, false, matchNumbers, arenaNumbering)}</div></div>`;
  return `<div class="card${tall ? ' tall' : ''}">
    <div class="card-head">
      <div class="row"><span><span class="pool-no">${esc(poolLabel(pool.ordinal))}</span>${pool.isWalkover ? `<span class="pool-flag">${esc(L.walkover.toUpperCase())}</span>` : ''}</span><span class="card-count">${esc(participantCountLabel(pool.members.length))}${bracketBits}${poomsaeBits}</span></div>
    </div>
    ${body}
    ${cardFooter(pool, mode)}
  </div>`;
}

/**
 * FINAL/OFFICIAL keeps only the two facts a public reader needs (structural reference: the legacy
 * sheet never showed a discipline label or readiness state per category, since one document is
 * always a single discipline and is never generated before it's ready). PREVIEW keeps the fuller
 * operator-facing line with discipline, format and readiness.
 */
function categoryInfoLine(c: ExportCategory, mode: ExportMode): string {
  if (mode === 'OFFICIAL') {
    const bits = [esc(participantCountLabel(c.participantCount)), `${c.pools.length} pool`];
    if (c.discipline === 'POOMSAE') bits.push(`${esc(L.format)}: ${esc(formatLabel(c.format))}`);
    return bits.join(' &middot; ');
  }
  const bits = [
    esc(disciplineLabel(c.discipline)),
    esc(participantCountLabel(c.participantCount)),
    `${c.pools.length} pool`,
  ];
  if (c.discipline === 'POOMSAE') bits.push(`${esc(L.format)}: ${esc(formatLabel(c.format))}`);
  bits.push(`Kesiapan: ${esc(readinessLabel(c.readiness))}`);
  return bits.join(' &middot; ');
}

/**
 * `showHeading`: a CATEGORY-scoped document already shows its one category's title integrated into
 * the main doc header (see `docHeader`/`buildSemiPrestasiCompactSheetHtml`), so nothing repeats it
 * here. A REVISION-scoped document has several categories, so each still needs a plain heading (no
 * boxed/backgrounded banner) to mark where one category's pools end and the next begin.
 */
function categorySection(
  c: ExportCategory,
  showHeading: boolean,
  mode: ExportMode,
  matchNumbers: ReadonlyMap<string, number>,
  arenaNumbering = false,
): string {
  const cards = c.pools.map((p) => poolCard(c, p, mode, matchNumbers, arenaNumbering)).join('');
  const heading = showHeading
    ? `<div class="cat-heading">${esc(formatOperatorCategoryTitle(c))}</div><div class="cat-info">${categoryInfoLine(c, mode)}</div>`
    : '';
  return `${heading}${cards || `<div class="bk-note">${esc(L.noPools)}</div>`}`;
}

function scheduledPoolSections(
  categories: readonly ExportCategory[],
  opts: RenderOptions,
  showHeading: boolean,
) {
  const populated = categories
    .map((category) => ({ ...category, pools: category.pools.filter((pool) => pool.members.length > 0) }))
    .filter((category) => category.pools.length > 0);
  const pools = orderArenaPools(
    populated.flatMap((category) =>
      category.pools.map((pool) => ({ ...pool, discipline: category.discipline, category })),
    ),
    opts.poolOrder,
  );
  const { numbers, restConflict } = resolveArenaMatchNumbers(pools, opts.includeByeNumbers ?? true);
  const cards = opts.poolOrder?.length
    ? pools.map((pool) =>
        showHeading
          ? categorySection({ ...pool.category, pools: [pool] }, true, opts.mode, numbers, true)
          : poolCard(pool.category, pool, opts.mode, numbers, true),
      )
    : populated.map((category) => categorySection(category, showHeading, opts.mode, numbers, true));
  return restNote(populated, restConflict) + cards.join('');
}

const fmtDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(d);
};

/**
 * `categoryTitle`: for a CATEGORY-scoped document, its one category's title is shown directly under
 * the main document title (table refinement -- layout correction) instead of a separate banner
 * further down the page; `null` for a REVISION-scoped document (there is no single category to name
 * here, and the old generic descriptive sentence is not replaced with anything).
 *
 * FINAL/OFFICIAL (structural reference: the legacy manually-produced bracket sheet): the revision/
 * status/generated-at/verification metadata block is dropped entirely -- it is an internal working
 * detail, not something a contingent reading their own bracket needs. PREVIEW is unaffected: it keeps
 * the full metadata block, since panitia still uses it for internal review/audit trail.
 */
function docHeader(model: ExportModel, opts: RenderOptions, categoryTitle: string | null): string {
  const categoryLine = categoryTitle ? `<div class="doc-category">${esc(categoryTitle)}</div>` : '';
  const metaBlock = metaBlockOrEmpty(model, opts);
  return `<div class="doc-head">
    <div>
      <div class="doc-kicker">${esc(model.tournament.name)}</div>
      <h1>${esc(L.documentTitle)}</h1>
      ${categoryLine}
    </div>
    ${metaBlock}
  </div>`;
}

/** Shared by `docHeader` and `sessionHeader` -- FINAL/OFFICIAL drops it, PREVIEW keeps it. */
function metaBlockOrEmpty(model: ExportModel, opts: RenderOptions): string {
  if (opts.mode === 'OFFICIAL') return '';
  return `<div class="doc-meta">
      <div class="doc-mode">${esc(modeLabel(opts.mode))}</div>
      <div>Revisi ${model.revision.revisionNo} &middot; Status: ${esc(revisionLifecycleLabel(model.revision.lifecycle))}</div>
      <div>Dibuat: ${esc(fmtDate(opts.generatedAt))}</div>
      <div>Kode verifikasi: ${esc(opts.verificationCode)}</div>
    </div>`;
}

/**
 * The header of an arena/day SESSION document (buildSemiPrestasiSessionSheetHtml): "DAY 1 · ARENA A ·
 * Kyorugi Semi Prestasi" as the main heading, with the weekday/date underneath. The classification
 * (discipline + stream) is read from the slot's own scheduled categories -- an arena/day slot fields
 * one classification in practice (the committee's own "Jadwal FIX" convention), so the first category
 * is authoritative; never fabricated when the slot has no categories at all.
 */
function sessionHeader(
  model: ExportModel,
  opts: RenderOptions,
  slot: ScheduleSlot,
  categories: readonly ExportCategory[],
): string {
  const first = categories[0];
  const classification = first
    ? ` &middot; ${esc(disciplineLabel(first.discipline))} ${esc(streamLabel(first.stream))}`
    : '';
  return `<div class="doc-head">
    <div>
      <div class="doc-kicker">${esc(model.tournament.name)}</div>
      <h1>DAY ${slot.dayNumber} &middot; ${esc(slot.arena)}${classification}</h1>
      <div class="doc-category">${esc(slot.dayLabel)}</div>
    </div>
    ${metaBlockOrEmpty(model, opts)}
  </div>`;
}

export interface SemiPrestasiCompactSheetHtml {
  readonly title: string;
  readonly html: string;
  /** Text for the (fixed, document-wide) Chromium page header. */
  readonly headerTitle: string;
}

/**
 * The full HTML of the sheet. `categoryId === null` covers every semi-prestasi category of the
 * model (REVISION scope); a category id covers just that one, and throws if it is not semi-prestasi.
 */
export function buildSemiPrestasiCompactSheetHtml(
  model: ExportModel,
  opts: RenderOptions,
  categoryId: string | null = null,
): SemiPrestasiCompactSheetHtml {
  const categories = selectSemiPrestasiCategories(model, categoryId);
  const single = categories.length === 1 && categoryId !== null ? categories[0] : undefined;
  const qualitySummary = categoryId === null ? qualitySummaryLabel(model.quality) : null;
  const qualityLine = qualitySummary ? `<div class="quality-line">${esc(qualitySummary)}</div>` : '';
  const singleCategoryTitle = single ? formatOperatorCategoryTitle(single) : null;
  const title = single
    ? `${L.documentTitle} · ${singleCategoryTitle}`
    : `${L.documentTitle} · ${model.tournament.name}`;
  // Each real match prints its own `resolvedDisplayNo` (see compact-bracket-svg.ts), the same number
  // already shown on the web bracket view -- `documentMatchNumbers` here only still supplies a number
  // for the one case that has no match row to carry one: a pool with no drawable bracket at all (a
  // lone walkover participant).
  const matchNumbers = documentMatchNumbers(categories.flatMap((c) => c.pools));
  const cards =
    opts.includeByeNumbers !== undefined
      ? scheduledPoolSections(categories, opts, !single)
      : categories.map((c) => categorySection(c, !single, opts.mode, matchNumbers)).join('');
  const body = `${docHeader(model, opts, singleCategoryTitle)}${qualityLine}${cards}`;
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>${PDF_BASE_CSS}${COMPACT_CSS}</style>
</head>
<body>
${watermarkHtml(opts.mode)}
${body}
</body>
</html>`;
  return {
    title,
    html,
    headerTitle: single
      ? `${model.tournament.name} · ${L.documentTitle} · ${formatOperatorCategoryTitle(single)}`
      : `${model.tournament.name} · ${L.documentTitle}`,
  };
}

export async function renderSemiPrestasiCompactDrawSheetPdf(
  model: ExportModel,
  opts: RenderOptions,
  categoryId: string | null = null,
): Promise<Uint8Array> {
  const { html, headerTitle } = buildSemiPrestasiCompactSheetHtml(model, opts, categoryId);
  const official = opts.mode === 'OFFICIAL';
  return renderHtmlToPdf(html, {
    // FINAL/OFFICIAL (structural reference: the legacy sheet): no running page-header breadcrumb and
    // no "bagan-tkd" branding footer -- only the page number, right-aligned with the bracket's own
    // right edge. The footer's page numbers are kept for both modes.
    ...(official ? {} : { headerTemplate: headerTemplate(headerTitle) }),
    footerTemplate: footerTemplate({ bare: official }),
    landscape: true,
  });
}

export interface SemiPrestasiSessionSheetHtml {
  readonly title: string;
  readonly html: string;
  /** Text for the (fixed, document-wide) Chromium page header; only used in PREVIEW. */
  readonly headerTitle: string;
}

function restNote(categories: readonly ExportCategory[], restConflict: boolean): string {
  const hasKyorugiRounds = categories.some(
    (category) =>
      category.discipline === 'KYORUGI' && category.pools.some((pool) => (pool.bracket?.rounds ?? 0) > 1),
  );
  if (!hasKyorugiRounds) return '';
  return `<div class="meta">Jeda Kyorugi minimal ${KYORUGI_REST_SLOTS} slot antar babak. Sisihkan waktu pertandingan untuk nomor kosong atau BYE dalam jeda.${restConflict ? ' Periksa nomor manual yang mengganggu urutan atau jeda.' : ''}</div>`;
}

/**
 * The full HTML of one arena/day SESSION document: every semi-prestasi category the committee's own
 * schedule (schedule.ts) places in `slot`, in the schedule's own row order -- a whole arena/day's
 * worth of brackets, KYORUGI and POOMSAE and every weight class alike, not one category at a time.
 * Throws if the schedule places no (drawn) semi-prestasi category in this slot at all, since an empty
 * arena/day document is never useful.
 */
export function buildSemiPrestasiSessionSheetHtml(
  model: ExportModel,
  opts: RenderOptions,
  slot: ScheduleSlot,
): SemiPrestasiSessionSheetHtml {
  const categories = categoriesForSlot(selectSemiPrestasiCategories(model, null), slot);
  if (categories.length === 0) {
    throw new Error(`no semi-prestasi categories scheduled for DAY ${slot.dayNumber} ${slot.arena}`);
  }
  const title = `${L.documentTitle} · DAY ${slot.dayNumber} · ${slot.arena}`;
  // FINAL/OFFICIAL (structural reference: the legacy sheet): no per-category heading between weight
  // classes either -- the row's own division/weight-class columns already say which category a leaf
  // belongs to, and the arena/day heading already names the shared classification. PREVIEW keeps the
  // heading: it is a detailed working document, not a print-ready public sheet.
  const showCategoryHeading = opts.mode !== 'OFFICIAL';
  const body = `${sessionHeader(model, opts, slot, categories)}${scheduledPoolSections(categories, opts, showCategoryHeading)}`;
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>${PDF_BASE_CSS}${COMPACT_CSS}</style>
</head>
<body>
${watermarkHtml(opts.mode)}
${body}
</body>
</html>`;
  return { title, html, headerTitle: `${model.tournament.name} · DAY ${slot.dayNumber} · ${slot.arena}` };
}

export async function renderSemiPrestasiSessionDrawSheetPdf(
  model: ExportModel,
  opts: RenderOptions,
  slot: ScheduleSlot,
): Promise<Uint8Array> {
  const { html, headerTitle } = buildSemiPrestasiSessionSheetHtml(model, opts, slot);
  const official = opts.mode === 'OFFICIAL';
  return renderHtmlToPdf(html, {
    ...(official ? {} : { headerTemplate: headerTemplate(headerTitle) }),
    footerTemplate: footerTemplate({ bare: official }),
    landscape: true,
  });
}
