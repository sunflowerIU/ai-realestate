export type ExcelPrimitive = string | number | boolean | null;

export interface InspectedSheet {
  sheetIndex: number;
  sheetName: string;

  headerRowNumber: number | null;

  headers: string[];

  sampleRows: ExcelPrimitive[][];

  totalRows: number;
  dataRows: number;
}

export interface WorkbookInspection {
  sheets: InspectedSheet[];
}
