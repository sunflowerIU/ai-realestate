import { Injectable } from "@nestjs/common";

import ExcelJS from "exceljs";

import { normalizeCellValue } from "./excel-cell.util.js";

import { normalizeHeader } from "./excel-header.util.js";

import { detectHeaderRow } from "./header-detector.js";

import type {
  ExcelPrimitive,
  InspectedSheet,
  WorkbookInspection,
} from "./types/workbook-inspection.js";
import type { Readable } from "node:stream";

const HEADER_SCAN_ROWS = 20;
const SAMPLE_ROW_LIMIT = 10;

interface WorksheetReaderWithName {
  name?: string;
}

@Injectable()
export class ExcelWorkbookInspectorService {
  //
  async inspect(stream: Readable): Promise<WorkbookInspection> {
    const workbook = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
      worksheets: "emit",
      sharedStrings: "cache",
      hyperlinks: "ignore",
      styles: "ignore",
    });

    const sheets: InspectedSheet[] = [];

    let sheetIndex = 0;

    for await (const worksheet of workbook) {
      sheetIndex++;

      const firstRows: ExcelPrimitive[][] = [];

      let totalRows = 0;

      for await (const row of worksheet) {
        totalRows++;

        /*
         * We only need a small amount
         * for structural inspection.
         */
        if (firstRows.length < HEADER_SCAN_ROWS + SAMPLE_ROW_LIMIT) {
          const values: ExcelPrimitive[] = [];

          for (let column = 1; column <= row.cellCount; column++) {
            values.push(normalizeCellValue(row.getCell(column)));
          }

          firstRows.push(values);
        }
      }
      const sheetName =
        (worksheet as typeof worksheet & WorksheetReaderWithName).name ??
        `Sheet${sheetIndex}`;

      const inspected = this.inspectSheet(
        sheetIndex,
        sheetName,
        firstRows,
        totalRows,
      );

      sheets.push(inspected);
    }

    return {
      sheets,
    };
  }

  //
  private inspectSheet(
    sheetIndex: number,
    sheetName: string,
    rows: ExcelPrimitive[][],
    totalRows: number,
  ): InspectedSheet {
    if (rows.length === 0) {
      return {
        sheetIndex,
        sheetName,

        headerRowNumber: null,

        headers: [],
        sampleRows: [],

        totalRows: 0,
        dataRows: 0,
      };
    }

    const headerIndex = detectHeaderRow(rows.slice(0, HEADER_SCAN_ROWS));

    if (headerIndex === null) {
      return {
        sheetIndex,
        sheetName,

        headerRowNumber: null,

        headers: [],
        sampleRows: [],

        totalRows,
        dataRows: 0,
      };
    }

    const headerRow = rows[headerIndex] ?? [];

    const headers = headerRow.map(normalizeHeader);

    const sampleRows = rows
      .slice(headerIndex + 1, headerIndex + 1 + SAMPLE_ROW_LIMIT)
      .filter((row) =>
        row.some((value) => value !== null && String(value).trim() !== ""),
      );

    return {
      sheetIndex,
      sheetName,

      /*
       * Excel row numbers start at 1.
       */
      headerRowNumber: headerIndex + 1,

      headers,

      sampleRows,

      totalRows,

      dataRows: Math.max(totalRows - (headerIndex + 1), 0),
    };
  }
}
