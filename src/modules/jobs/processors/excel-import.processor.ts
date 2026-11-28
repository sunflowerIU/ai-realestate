import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { Job } from "bullmq";
import { DatabaseService } from "../../../database/database.service.js";
import { JOBS, QUEUES } from "../jobs.constant.js";
import type { ExcelImportJobData } from "../types/excel-import-job.js";
import type { ObjectStorageService } from "../../storage/object-storage.service.js";
import type { ExcelWorkbookInspectorService } from "../../imports/excel/excel-workbook-inspector.service.js";
import type { ExcelImportService } from "../../imports/excel/excel-import.service.js";

@Processor(QUEUES.EXCEL_IMPORT, {
  concurrency: 2,
})
@Injectable()
export class ExcelImportProcessor extends WorkerHost {
  private readonly logger = new Logger(ExcelImportProcessor.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly storage: ObjectStorageService,
    private readonly inspector: ExcelWorkbookInspectorService,
    private readonly excelImports: ExcelImportService,
  ) {
    super();
  }

  //
  async process(job: Job<ExcelImportJobData>) {
    if (job.name !== JOBS.PROCESS_EXCEL_IMPORT) {
      throw new Error(`Unsupported job: ${job.name}`);
    }

    const { importJobId, agentId } = job.data;

    this.logger.log(`Processing Excel import ${importJobId}`);

    const importJob = await this.db.importJob.findFirst({
      where: {
        id: importJobId,
        agentId,
      },
    });

    if (!importJob) {
      throw new Error(`Import job ${importJobId} not found`);
    }

    await this.db.importJob.update({
      where: { id: importJob.id },
      data: {
        status: "PROCESSING",
        startedAt: importJob.startedAt ?? new Date(),
      },
    });
    /*
     * Actual Excel work goes here
     * in the next section.
     */
    const stream = await this.storage.getObjectStream(importJob.objectKey);

    const inspection = await this.inspector.inspect(stream);

    await this.excelImports.saveInspection(importJob.id, inspection);

    this.logger.log(
      `Workbook ${importJob.id} inspected: ${inspection.sheets.length} sheets`,
    );
  }

  //
  // get worker(): Worker<
  //   any,
  //   any,
  //   string,
  //   RedisQueueBackend,
  //   JobProgress,
  //   ConnectionOptions
  // > {}
}
