import { Module } from "@nestjs/common";
import { ImageUploadController, WebsiteLogoUploadController } from "./image-upload.controller.js";
import { ImageUploadRepository } from "./image-upload.repository.js";
import { ImageUploadService } from "./image-upload.service.js";

@Module({
  controllers: [ImageUploadController, WebsiteLogoUploadController],
  providers: [ImageUploadRepository, ImageUploadService],
})
export class ImageUploadModule {}
