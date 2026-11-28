import type { ExcelPrimitive } from "./types/workbook-inspection.js";

export function detectHeaderRow(rows: ExcelPrimitive[][]): number | null {
  let bestIndex: number | null = null;

  let bestScore = 0;

  rows.forEach((row, index) => {
    const values = row.filter(
      (value) => value !== null && String(value).trim() !== "",
    );

    if (values.length < 2) {
      return;
    }

    const stringValues = values.filter((value) => typeof value === "string");

    const uniqueValues = new Set(
      values.map((value) => String(value).trim().toLowerCase()),
    );

    /*
     * Header rows usually contain
     * mostly text and distinct labels.
     */
    const score = stringValues.length * 2 + uniqueValues.size;

    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });

  return bestIndex;
}
