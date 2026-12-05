import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";
import type { CreateInquiryInput, ListInquiriesInput } from "./inquiries.schema.js";

@Injectable()
export class InquiriesRepository {
  constructor(private readonly db: DatabaseService) {}

  create(agentId: string, input: CreateInquiryInput) {
    return this.db.inquiry.create({ data: {
      agentId,
      name: input.name,
      message: input.message,
      email: input.email || null,
      phone: input.phone || null,
    } });
  }

  list(agentId: string, input: ListInquiriesInput, skip: number, take: number) {
    const where = { agentId, ...(input.viewed === "all" ? {} : { viewedAt: input.viewed === "unread" ? null : { not: null } }) };
    return Promise.all([
      this.db.inquiry.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }),
      this.db.inquiry.count({ where }),
      this.db.inquiry.count({ where: { agentId, viewedAt: null } }),
    ]);
  }

  findOne(agentId: string, id: string) {
    return this.db.inquiry.findFirst({ where: { agentId, id } });
  }

  markViewed(agentId: string, id: string) {
    return this.db.inquiry.updateMany({ where: { agentId, id, viewedAt: null }, data: { viewedAt: new Date() } });
  }
}
