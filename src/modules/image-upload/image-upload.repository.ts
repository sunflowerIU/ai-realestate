import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";

@Injectable()
export class ImageUploadRepository {
  constructor(private readonly db: DatabaseService) {}

  findProperty(agentId: string, propertyId: string) {
    return this.db.property.findFirst({
      where: { id: propertyId, agentId },
      select: { id: true, code: true },
    });
  }

  findWebsite(agentId: string) {
    return this.db.tenantWebsite.findUnique({
      where: { tenantId: agentId },
      select: { tenantId: true },
    });
  }

  updateWebsiteLogo(agentId: string, logoUrl: string) {
    return this.db.tenantWebsite.updateMany({
      where: { tenantId: agentId },
      data: { logoUrl },
    });
  }

  list(propertyId: string) {
    return this.db.propertyImage.findMany({
      where: { propertyId },
      orderBy: { position: "asc" },
    });
  }

  async add(
    agentId: string,
    propertyId: string,
    objectKey: string,
    contentType: string,
    fileSizeBytes: bigint,
  ) {
    return this.db.transaction(async (tx) => {
      const property = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Property" WHERE "id" = ${propertyId}::uuid AND "agentId" = ${agentId}::uuid FOR UPDATE
      `;
      if (property.length === 0) return { kind: "not-found" as const };
      const existing = await tx.propertyImage.findMany({
        where: { propertyId },
        orderBy: { position: "asc" },
      });
      const duplicate = existing.find((image) => image.objectKey === objectKey);
      if (duplicate) return { kind: "existing" as const, image: duplicate };
      if (existing.length >= 5) return { kind: "full" as const };
      const image = await tx.propertyImage.create({
        data: {
          propertyId,
          objectKey,
          contentType,
          fileSizeBytes,
          position: existing.length + 1,
          isCover: existing.length === 0,
        },
      });
      return { kind: "created" as const, image };
    });
  }

  async replaceCover(
    agentId: string,
    propertyId: string,
    objectKey: string,
    contentType: string,
    fileSizeBytes: bigint,
  ) {
    return this.db.transaction(async (tx) => {
      const property = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Property" WHERE "id" = ${propertyId}::uuid AND "agentId" = ${agentId}::uuid FOR UPDATE
      `;
      if (property.length === 0) return null;
      const cover = await tx.propertyImage.findFirst({
        where: { propertyId, isCover: true },
      });
      if (!cover) return null;
      return tx.propertyImage.update({
        where: { id: cover.id },
        data: { objectKey, contentType, fileSizeBytes },
      });
    });
  }
}
