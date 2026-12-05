import { Module } from "@nestjs/common";
import { TenantWebsiteRepository } from "../tenant-websites/tenant-website.repository.js";
import { InquiriesController, PublicInquiriesController } from "./inquiries.controller.js";
import { InquiriesRepository } from "./inquiries.repository.js";
import { InquiriesService } from "./inquiries.service.js";

@Module({
  controllers: [InquiriesController, PublicInquiriesController],
  providers: [InquiriesRepository, InquiriesService, TenantWebsiteRepository],
})
export class InquiriesModule {}
