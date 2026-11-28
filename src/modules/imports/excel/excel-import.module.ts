import { Module } from "@nestjs/common";
import { StorageModule } from "../../storage/storage.module.js";
import { ExcelImportController } from "./excel-import.controller.js";
import { ExcelImportService } from "./excel-import.service.js";
import { QueueModule } from "../../jobs/queue.module.js";
import { ExcelWorkbookInspectorService } from "./excel-workbook-inspector.service.js";

@Module({
  imports: [StorageModule, QueueModule],

  controllers: [ExcelImportController],

  providers: [ExcelImportService, ExcelWorkbookInspectorService],

  exports: [ExcelImportService, ExcelWorkbookInspectorService],
})
export class ImportsModule {}
