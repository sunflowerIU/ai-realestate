import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../database/database.service.js";
import type { Prisma } from "../../database/prisma-client.js";
import { propertySearchOrderBy, propertySearchWhere } from "./property-search.js";
import type { ListPropertiesInput } from "./properties.schema.js";

@Injectable()
export class PropertiesRepository {
  constructor(private readonly db: DatabaseService) {}

  create(data: Prisma.PropertyUncheckedCreateInput) {
    return this.db.property.create({ data });
  }
  delete(agentId: string, id: string) {
    return this.db.property.deleteMany({ where: { id, agentId } });
  }

  findOne(agentId: string, id: string) {
    return this.db.property.findFirst({ where: { id, agentId } });
  }

  async highestNumericCode(): Promise<string | null> {
    const rows = await this.db.queryRaw<Array<{ maxNumber: string | null }>>`
      SELECT MAX(SUBSTRING("code" FROM 2)::numeric)::text AS "maxNumber"
      FROM "Property"
      WHERE "code" ~ '^p[0-9]+$'
    `;
    return rows[0]?.maxNumber ?? null;
  }

  update(
    agentId: string,
    id: string,
    data: Prisma.PropertyUpdateManyMutationInput,
  ) {
    return this.db.property.updateMany({ where: { id, agentId }, data });
  }

  list(
    agentId: string,
    input: ListPropertiesInput,
    skip: number,
    take: number,
  ) {
    const where: Prisma.PropertyWhereInput = {
      ...propertySearchWhere(input),
      agentId,
      status: input.status ?? { not: "ARCHIVED" },
      ...(input.publishStatus ? { publishStatus: input.publishStatus } : {}),
      ...(input.ownerClientId ? { ownerClientId: input.ownerClientId } : {}),
    };
    return Promise.all([
      this.db.property.findMany({
        where,
        orderBy: propertySearchOrderBy(input),
        skip,
        take,
      }),
      this.db.property.count({ where }),
    ]);
  }
}
