import type ExcelJS from "exceljs";

import type { ExcelPrimitive } from "./types/workbook-inspection.js";

export function normalizeCellValue(cell: ExcelJS.Cell): ExcelPrimitive {
  const value = cell.value;

  if (value === null || value === undefined) {
    return null;
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object" && "result" in value) {
    const result = value.result;

    if (
      typeof result === "string" ||
      typeof result === "number" ||
      typeof result === "boolean"
    ) {
      return result;
    }

    return cell.text || null;
  }

  return cell.text || null;
}
