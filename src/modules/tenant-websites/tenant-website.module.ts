import { Module } from "@nestjs/common";
import { TenantWebsiteController, PublicTenantWebsiteController } from "./tenant-website.controller.js";
import { TenantWebsiteRepository } from "./tenant-website.repository.js";
import { TenantWebsiteService } from "./tenant-website.service.js";

@Module({
  controllers: [TenantWebsiteController, PublicTenantWebsiteController],
  providers: [TenantWebsiteRepository, TenantWebsiteService],
})
export class TenantWebsiteModule {}
