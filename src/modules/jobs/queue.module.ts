import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { QUEUES } from "./jobs.constant.js";
import { ExcelImportQueueService } from "./excel-import-queue.service.js";

// forRoot(): provide configuration directly.
// forRootAsync(): generate configuration dynamically, potentially using injected services.

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        return {
          connection: {
            host: config.getOrThrow<string>("REDIS_HOST"),
            port: config.getOrThrow<number>("REDIS_PORT"),
          },
        };
      },
    }),

    BullModule.registerQueue({ name: QUEUES.EXCEL_IMPORT }),
  ],
  providers: [ExcelImportQueueService],
  exports: [BullModule, ExcelImportQueueService],
})
export class QueueModule {}
