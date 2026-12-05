import { createHmac, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AppError,
  ConflictError,
  NotFoundError,
} from "../../common/errors/app-error.js";
import { Prisma, type PropertyImage } from "../../database/prisma-client.js";
import type { Environment } from "../../config/environment.js";
import { ImageUploadRepository } from "./image-upload.repository.js";

type ImageKitFile = {
  fileId: string;
  filePath: string;
  fileType: string;
  mime: string;
  size: number;
};

const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

@Injectable()
export class ImageUploadService {
  constructor(
    private readonly repository: ImageUploadRepository,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  private folder(agentId: string, code: string | null) {
    if (!code || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(code)) {
      throw new AppError("VALIDATION_ERROR", "Set a property code using letters, numbers, dots, dashes, or underscores before uploading images", 400);
    }
    return `/properties/${agentId}/${code}`;
  }

  private logoFolder(agentId: string) {
    return `/tenant-websites/${agentId}/logo`;
  }

  private imageUrl(filePath: string) {
    const path = filePath.split("/").map(encodeURIComponent).join("/");
    return `${this.config.get("IMAGEKIT_URL_ENDPOINT", { infer: true }).replace(/\/$/, "")}${path}`;
  }

  private present(image: PropertyImage) {
    return {
      id: image.id,
      fileName: image.objectKey.split("/").at(-1),
      objectKey: image.objectKey,
      url: this.imageUrl(image.objectKey),
      contentType: image.contentType,
      fileSizeBytes: image.fileSizeBytes?.toString() ?? null,
      position: image.position,
      isCover: image.isCover,
    };
  }

  private async requireProperty(agentId: string, propertyId: string) {
    const property = await this.repository.findProperty(agentId, propertyId);
    if (!property) {
      throw new NotFoundError("Property not found");
    }
    return property;
  }

  async createUploadAuth(agentId: string, propertyId: string) {
    const property = await this.requireProperty(agentId, propertyId);
    return this.uploadAuth(this.folder(agentId, property.code));
  }

  async createLogoUploadAuth(agentId: string) {
    if (!(await this.repository.findWebsite(agentId))) {
      throw new NotFoundError("Website not found");
    }
    return this.uploadAuth(this.logoFolder(agentId));
  }

  private uploadAuth(folder: string) {
    const token = randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 15 * 60;
    const signature = createHmac(
      "sha1",
      this.config.get("IMAGEKIT_PRIVATE_KEY", { infer: true }),
    )
      .update(`${token}${expire}`)
      .digest("hex");
    return {
      uploadUrl: UPLOAD_URL,
      urlEndpoint: this.config.get("IMAGEKIT_URL_ENDPOINT", { infer: true }),
      publicKey: this.config.get("IMAGEKIT_PUBLIC_KEY", { infer: true }),
      token,
      expire,
      signature,
      folder,
      useUniqueFileName: true,
    };
  }

  private async getImageKitFile(fileId: string): Promise<ImageKitFile> {
    let response: Response;
    try {
      response = await fetch(
        `https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}/details`,
        {
          headers: {
            Authorization: `Basic ${Buffer.from(`${this.config.get("IMAGEKIT_PRIVATE_KEY", { infer: true })}:`).toString("base64")}`,
          },
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      throw new AppError("SERVICE_UNAVAILABLE", "ImageKit is unavailable", 503);
    }
    if (response.status === 404)
      throw new NotFoundError("Uploaded image not found");
    if (!response.ok)
      throw new AppError(
        "SERVICE_UNAVAILABLE",
        "Could not verify ImageKit upload",
        503,
      );
    let file: Partial<ImageKitFile>;
    try {
      file = (await response.json()) as Partial<ImageKitFile>;
    } catch {
      throw new AppError(
        "SERVICE_UNAVAILABLE",
        "Invalid ImageKit response",
        503,
      );
    }
    if (
      file.fileId !== fileId ||
      typeof file.filePath !== "string" ||
      file.fileType !== "image" ||
      typeof file.mime !== "string" ||
      !file.mime.startsWith("image/") ||
      !Number.isSafeInteger(file.size) ||
      file.size! < 1
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Uploaded file is not a valid image",
        400,
      );
    }
    return file as ImageKitFile;
  }

  async confirm(agentId: string, propertyId: string, fileId: string) {
    const property = await this.requireProperty(agentId, propertyId);
    const file = await this.getImageKitFile(fileId);
    if (
      !file.filePath.startsWith(`${this.folder(agentId, property.code)}/`) ||
      !file.filePath.split("/").at(-1)
    ) {
      throw new AppError(
        "FORBIDDEN",
        "Image does not belong to this property",
        403,
      );
    }
    try {
      const result = await this.repository.add(
        agentId,
        propertyId,
        file.filePath,
        file.mime,
        BigInt(file.size),
      );
      if (result.kind === "not-found")
        throw new NotFoundError("Property not found");
      if (result.kind === "full")
        throw new ConflictError("Property already has five images");
      return this.present(result.image);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictError(
          "Image already attached or image position occupied",
        );
      }
      throw error;
    }
  }

  async replaceCover(agentId: string, propertyId: string, fileId: string) {
    const property = await this.requireProperty(agentId, propertyId);
    const file = await this.getImageKitFile(fileId);
    if (
      !file.filePath.startsWith(`${this.folder(agentId, property.code)}/`) ||
      !file.filePath.split("/").at(-1)
    ) {
      throw new AppError("FORBIDDEN", "Image does not belong to this property", 403);
    }
    try {
      const image = await this.repository.replaceCover(
        agentId,
        propertyId,
        file.filePath,
        file.mime,
        BigInt(file.size),
      );
      if (!image) throw new NotFoundError("Property cover not found");
      return this.present(image);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("Image already attached to this property");
      }
      throw error;
    }
  }

  async confirmLogo(agentId: string, fileId: string) {
    if (!(await this.repository.findWebsite(agentId))) {
      throw new NotFoundError("Website not found");
    }
    const file = await this.getImageKitFile(fileId);
    if (
      !file.filePath.startsWith(`${this.logoFolder(agentId)}/`) ||
      !file.filePath.split("/").at(-1)
    ) {
      throw new AppError("FORBIDDEN", "Image does not belong to this website", 403);
    }
    const logoUrl = this.imageUrl(file.filePath);
    if (logoUrl.length > 2048) {
      throw new AppError("VALIDATION_ERROR", "Logo URL is too long", 400);
    }
    const result = await this.repository.updateWebsiteLogo(agentId, logoUrl);
    if (result.count !== 1) throw new NotFoundError("Website not found");
    return { logoUrl };
  }

  async list(agentId: string, propertyId: string) {
    await this.requireProperty(agentId, propertyId);
    return (await this.repository.list(propertyId)).map((image) =>
      this.present(image),
    );
  }
}
