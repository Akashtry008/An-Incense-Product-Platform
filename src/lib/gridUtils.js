/**
 * Split `total` items into rows of at most `maxPerRow` items so every row is as
 * evenly balanced as possible (no sparse trailing orphan row).
 *
 * @param {number} total
 * @param {number} maxPerRow
 * @returns {number[]} Array of row sizes matching each item's position.
 */
function buildItemRowSizes(total, maxPerRow) {
  if (total <= 0) return [];
  const safeMax = Math.max(1, maxPerRow);
  const numRows = Math.ceil(total / safeMax);
  const baseSize = Math.floor(total / numRows);
  const extra = total % numRows;

  const itemRowSizes = new Array(total);
  let cursor = 0;
  for (let rowIdx = 0; rowIdx < numRows; rowIdx += 1) {
    const rowSize = rowIdx < extra ? baseSize + 1 : baseSize;
    for (let k = 0; k < rowSize; k += 1) {
      itemRowSizes[cursor] = rowSize;
      cursor += 1;
    }
  }
  return itemRowSizes;
}

/**
 * Compute per-item CSS grid span custom properties (`--desk-span`, `--tab-span`,
 * `--mob-span`) for a 60 / 6 / 2 column responsive grid so every row spans 100%
 * width regardless of card count.
 *
 * @param {number} total
 * @param {{ desktopMax?: number, tabletMax?: number, mobileMax?: number }} [options]
 * @returns {Array<{ '--desk-span': number, '--tab-span': number, '--mob-span': number }>}
 */
export function computeBalancedGridSpans(
  total,
  { desktopMax = 5, tabletMax = 3, mobileMax = 2 } = {}
) {
  if (!total || total <= 0) return [];

  const deskSizes = buildItemRowSizes(total, Math.min(6, Math.max(1, desktopMax)));
  const tabSizes = buildItemRowSizes(total, Math.min(3, Math.max(1, tabletMax)));
  const mobSizes = buildItemRowSizes(total, Math.min(2, Math.max(1, mobileMax)));

  const spans = new Array(total);
  for (let i = 0; i < total; i += 1) {
    spans[i] = {
      '--desk-span': Math.round(60 / deskSizes[i]),
      '--tab-span': Math.round(6 / tabSizes[i]),
      '--mob-span': Math.round(2 / mobSizes[i]),
    };
  }
  return spans;
}
