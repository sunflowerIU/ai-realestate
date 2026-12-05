import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import { uuidSchema } from "../../common/pipes/uuid.schema.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { RolesGuard } from "../auth/guards/roles.guard.js";
import type { AuthenticatedUser } from "../auth/types/authenticated-user.js";
import { ImageUploadService } from "./image-upload.service.js";
import { confirmImageSchema, type ConfirmImageInput } from "./image-upload.schema.js";

@Controller("properties/:propertyId/images")
@UseGuards(RolesGuard)
@Roles("AGENT")
export class ImageUploadController {
  constructor(private readonly images: ImageUploadService) {}

  @Post("upload-auth")
  createUploadAuth(
    @CurrentUser() auth: AuthenticatedUser,
    @Param("propertyId", new ZodValidationPipe(uuidSchema)) propertyId: string,
  ) {
    return this.images.createUploadAuth(auth.userId, propertyId);
  }

  @Post()
  confirm(
    @CurrentUser() auth: AuthenticatedUser,
    @Param("propertyId", new ZodValidationPipe(uuidSchema)) propertyId: string,
    @Body(new ZodValidationPipe(confirmImageSchema)) input: ConfirmImageInput,
  ) {
    return this.images.confirm(auth.userId, propertyId, input.fileId);
  }

  @Post("cover")
  replaceCover(
    @CurrentUser() auth: AuthenticatedUser,
    @Param("propertyId", new ZodValidationPipe(uuidSchema)) propertyId: string,
    @Body(new ZodValidationPipe(confirmImageSchema)) input: ConfirmImageInput,
  ) {
    return this.images.replaceCover(auth.userId, propertyId, input.fileId);
  }

  @Get()
  list(
    @CurrentUser() auth: AuthenticatedUser,
    @Param("propertyId", new ZodValidationPipe(uuidSchema)) propertyId: string,
  ) {
    return this.images.list(auth.userId, propertyId);
  }
}

@Controller("tenant-website/logo")
@UseGuards(RolesGuard)
@Roles("AGENT")
export class WebsiteLogoUploadController {
  constructor(private readonly images: ImageUploadService) {}

  @Post("upload-auth")
  createUploadAuth(@CurrentUser() auth: AuthenticatedUser) {
    return this.images.createLogoUploadAuth(auth.userId);
  }

  @Post()
  confirm(
    @CurrentUser() auth: AuthenticatedUser,
    @Body(new ZodValidationPipe(confirmImageSchema)) input: ConfirmImageInput,
  ) {
    return this.images.confirmLogo(auth.userId, input.fileId);
  }
}
