import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { JOBS, QUEUES } from "./jobs.constant.js";
import { Queue } from "bullmq";
import type { ExcelImportJobData } from "./types/excel-import-job.js";

@Injectable()
export class ExcelImportQueueService {
  constructor(
    @InjectQueue(QUEUES.EXCEL_IMPORT)
    private readonly queue: Queue<ExcelImportJobData>,
  ) {}

  //
  async enqueue(data: ExcelImportJobData) {
    return this.queue.add(JOBS.PROCESS_EXCEL_IMPORT, data, {
      /*
       * Same import should not casually
       * produce multiple queue jobs.
       */
      jobId: data.importJobId,
      attempts: 3,
      backoff: {
        //This controls how long BullMQ waits before retrying a failed job. millisec
        type: "exponential",
        delay: 2_000,
      },
      removeOnComplete: {
        //"Remove completed jobs after they have been kept for 24 hours."
        age: 24 * 60 * 60,
      },
      removeOnFail: {
        //Same concept, but for failed jobs.
        age: 7 * 24 * 60 * 60,
      },
    });
  }
}
