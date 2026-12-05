import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import { uuidSchema } from "../../common/pipes/uuid.schema.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { RolesGuard } from "../auth/guards/roles.guard.js";
import type { AuthenticatedUser } from "../auth/types/authenticated-user.js";
import { InquiriesService } from "./inquiries.service.js";
import { createInquirySchema, listInquiriesSchema, type CreateInquiryInput, type ListInquiriesInput } from "./inquiries.schema.js";

@Controller("public/inquiries")
export class PublicInquiriesController {
  constructor(private readonly inquiries: InquiriesService) {}

  @Public()
  @Post()
  create(@Body(new ZodValidationPipe(createInquirySchema)) input: CreateInquiryInput) {
    return this.inquiries.create(input);
  }
}

@Controller("inquiries")
@UseGuards(RolesGuard)
@Roles("AGENT")
export class InquiriesController {
  constructor(private readonly inquiries: InquiriesService) {}

  @Get()
  list(@CurrentUser() auth: AuthenticatedUser, @Query(new ZodValidationPipe(listInquiriesSchema)) input: ListInquiriesInput) {
    return this.inquiries.list(auth.userId, input);
  }

  @Get(":id")
  get(@CurrentUser() auth: AuthenticatedUser, @Param("id", new ZodValidationPipe(uuidSchema)) id: string) {
    return this.inquiries.get(auth.userId, id);
  }

  @Patch(":id/viewed")
  markViewed(@CurrentUser() auth: AuthenticatedUser, @Param("id", new ZodValidationPipe(uuidSchema)) id: string) {
    return this.inquiries.markViewed(auth.userId, id);
  }
}
