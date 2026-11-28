import { Module } from "@nestjs/common";
import { ObjectStorageService } from "./object-storage.service.js";
import { ConfigModule, ConfigService } from "@nestjs/config";

@Module({
  providers: [ObjectStorageService],
  exports: [ObjectStorageService],
})
export class StorageModule {}
