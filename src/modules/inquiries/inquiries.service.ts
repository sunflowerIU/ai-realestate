import { Injectable } from "@nestjs/common";
import { NotFoundError } from "../../common/errors/app-error.js";
import { paginate } from "../../common/pagination/pagination.js";
import { toPagination } from "../../common/pagination/pagination.schema.js";
import { TenantWebsiteRepository } from "../tenant-websites/tenant-website.repository.js";
import { InquiriesRepository } from "./inquiries.repository.js";
import type { CreateInquiryInput, ListInquiriesInput } from "./inquiries.schema.js";

@Injectable()
export class InquiriesService {
  constructor(private readonly inquiries: InquiriesRepository, private readonly websites: TenantWebsiteRepository) {}

  async create(input: CreateInquiryInput) {
    const website = await this.websites.findPublic(input);
    if (!website) throw new NotFoundError("Website not found");
    const inquiry = await this.inquiries.create(website.tenantId, input);
    return { id: inquiry.id, createdAt: inquiry.createdAt };
  }

  async list(agentId: string, input: ListInquiriesInput) {
    const { skip, take, page, pageSize } = toPagination(input);
    const [items, total, unreadCount] = await this.inquiries.list(agentId, input, skip, take);
    return { ...paginate(items, page, pageSize, total), unreadCount };
  }

  async get(agentId: string, id: string) {
    const inquiry = await this.inquiries.findOne(agentId, id);
    if (!inquiry) throw new NotFoundError("Inquiry not found");
    return inquiry;
  }

  async markViewed(agentId: string, id: string) {
    await this.inquiries.markViewed(agentId, id);
    return this.get(agentId, id);
  }
}
