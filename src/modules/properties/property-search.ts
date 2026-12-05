import { toSquareMillimeters } from "../../common/nepal/units.js";
import type { Prisma } from "../../database/prisma-client.js";
import type { PropertySearchInput } from "./properties.schema.js";

export function propertySearchWhere(input: PropertySearchInput): Prisma.PropertyWhereInput {
  return {
    ...(input.propertyType ? { propertyType: input.propertyType } : {}),
    ...(input.transactionType ? { transactionType: input.transactionType } : {}),
    ...(input.minBedrooms !== undefined
      ? { bedrooms: { gte: input.minBedrooms } }
      : {}),
    ...(input.minRoadAccessMeters !== undefined
      ? { roadAccessMeters: { gte: input.minRoadAccessMeters } }
      : {}),
    ...(input.minPriceNpr !== undefined || input.maxPriceNpr !== undefined
      ? {
          priceNpr: {
            ...(input.minPriceNpr !== undefined
              ? { gte: BigInt(input.minPriceNpr) }
              : {}),
            ...(input.maxPriceNpr !== undefined
              ? { lte: BigInt(input.maxPriceNpr) }
              : {}),
          },
        }
      : {}),
    ...(input.minLandAreaSqM !== undefined || input.maxLandAreaSqM !== undefined
      ? {
          landAreaSqMm: {
            ...(input.minLandAreaSqM !== undefined
              ? { gte: toSquareMillimeters(input.minLandAreaSqM, "SQ_M") }
              : {}),
            ...(input.maxLandAreaSqM !== undefined
              ? { lte: toSquareMillimeters(input.maxLandAreaSqM, "SQ_M") }
              : {}),
          },
        }
      : {}),
    ...(input.location
      ? {
          OR: [
            { province: { contains: input.location, mode: "insensitive" } },
            { district: { contains: input.location, mode: "insensitive" } },
            { municipality: { contains: input.location, mode: "insensitive" } },
            { locality: { contains: input.location, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(input.search
      ? {
          AND: [{ OR: [
            { code: { contains: input.search, mode: "insensitive" } },
            { title: { contains: input.search, mode: "insensitive" } },
            { description: { contains: input.search, mode: "insensitive" } },
          ] }],
        }
      : {}),
  };
}

export function propertySearchOrderBy(input: PropertySearchInput): Prisma.PropertyOrderByWithRelationInput[] {
  const orderBy: Prisma.PropertyOrderByWithRelationInput =
    input.sort === "price_asc"
      ? { priceNpr: "asc" }
      : input.sort === "price_desc"
        ? { priceNpr: "desc" }
        : { createdAt: input.sort === "oldest" ? "asc" : "desc" };
  return [orderBy, { id: "asc" }];
}
