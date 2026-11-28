import { Module } from "@nestjs/common";
import { QueueModule } from "./modules/jobs/queue.module.js";
import { ExcelImportProcessor } from "./modules/jobs/processors/excel-import.processor.js";
import { ConfigModule } from "@nestjs/config";
import { validateEnvironment } from "./config/environment.js";
import { ImportsModule } from "./modules/imports/excel/excel-import.module.js";
import { StorageModule } from "./modules/storage/storage.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
      cache: true,
      validate: validateEnvironment,
    }),
    QueueModule,
    ImportsModule,
    StorageModule,
  ],
  providers: [ExcelImportProcessor],
})
export class WorkerAppModule {}
