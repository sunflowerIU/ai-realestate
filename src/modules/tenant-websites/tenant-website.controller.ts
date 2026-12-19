import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import { uuidSchema } from "../../common/pipes/uuid.schema.js";
import { z } from "zod";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { RolesGuard } from "../auth/guards/roles.guard.js";
import type { AuthenticatedUser } from "../auth/types/authenticated-user.js";
import {
  createTenantWebsiteSchema,
  publicTenantPropertiesQuerySchema,
  publicTenantWebsiteQuerySchema,
  updateTenantWebsiteSchema,
  type PublicTenantPropertiesQuery,
  type PublicTenantWebsiteQuery,
  type TenantWebsiteInput,
} from "./tenant-website.schema.js";
import { TenantWebsiteService } from "./tenant-website.service.js";

@Controller("tenant-website")
@UseGuards(RolesGuard)
@Roles("AGENT")
export class TenantWebsiteController {
  constructor(private readonly websites: TenantWebsiteService) {}

  @Post()
  create(
    @CurrentUser() auth: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTenantWebsiteSchema))
    input: TenantWebsiteInput,
  ) {
    return this.websites.create(auth.userId, input);
  }

  @Get()
  get(@CurrentUser() auth: AuthenticatedUser) {
    return this.websites.getOwn(auth.userId);
  }

  @Patch()
  update(
    @CurrentUser() auth: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateTenantWebsiteSchema))
    input: TenantWebsiteInput,
  ) {
    return this.websites.update(auth.userId, input);
  }

  @Post("verify-domain")
  verifyDomain(@CurrentUser() auth: AuthenticatedUser) {
    return this.websites.verifyDomain(auth.userId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@CurrentUser() auth: AuthenticatedUser) {
    return this.websites.delete(auth.userId);
  }
}

@Controller("public/tenant-website")
export class PublicTenantWebsiteController {
  constructor(private readonly websites: TenantWebsiteService) {}

  @Public()
  @Get()
  get(
    @Query(new ZodValidationPipe(publicTenantWebsiteQuerySchema))
    input: PublicTenantWebsiteQuery,
  ) {
    return this.websites.getPublic(input);
  }

  @Public()
  @Get("properties")
  listProperties(
    @Query(new ZodValidationPipe(publicTenantPropertiesQuerySchema))
    input: PublicTenantPropertiesQuery,
  ) {
    return this.websites.listPublicProperties(input);
  }

  @Public()
  @Get("properties/:id")
  getProperty(
    @Param(
      "id",
      new ZodValidationPipe(
        z.union([uuidSchema, z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)]),
      ),
    )
    id: string,
    @Query(new ZodValidationPipe(publicTenantWebsiteQuerySchema))
    input: PublicTenantWebsiteQuery,
  ) {
    return this.websites.getPublicProperty(input, id);
  }
}
