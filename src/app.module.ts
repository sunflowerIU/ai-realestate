import { fileURLToPath } from "node:url";
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_FILTER } from "@nestjs/core";
import { LoggerModule } from "nestjs-pino";
import { GlobalExceptionFilter } from "./common/errors/global-exception.filter.js";
import { validateEnvironment } from "./config/environment.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { createLoggerConfig } from "./logging.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { UsersModule } from "./modules/users/users.module.js";
import { AdminAgentsModule } from "./modules/admin/agents/admin-agents.module.js";
import { ClientsModule } from "./modules/clients/clients.module.js";
import { PropertiesModule } from "./modules/properties/properties.module.js";
import { TenantWebsiteModule } from "./modules/tenant-websites/tenant-website.module.js";
import { InquiriesModule } from "./modules/inquiries/inquiries.module.js";
import { RequirementsModule } from "./modules/requirements/requirements.module.js";
import { ActivitiesModule } from "./modules/activities/activities.module.js";
import { VisitsModule } from "./modules/visits/visits.module.js";
import { DealsModule } from "./modules/deals/deals.module.js";
import { AiModule } from "./modules/ai/ai.module.js";
import { ImageUploadModule } from "./modules/image-upload/image-upload.module.js";
// import { ImportsModule } from "./modules/imports/excel/excel-import.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: fileURLToPath(new URL("../.env", import.meta.url)),
      validate: validateEnvironment,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createLoggerConfig(config.get<string>("NODE_ENV") ?? "development"),
    }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    UsersModule,
    AdminAgentsModule,
    ClientsModule,
    PropertiesModule,
    TenantWebsiteModule,
    InquiriesModule,
    RequirementsModule,
    ActivitiesModule,
    VisitsModule,
    DealsModule,
    AiModule,
    ImageUploadModule,
    // ImportsModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: GlobalExceptionFilter }],
})
export class AppModule {}
