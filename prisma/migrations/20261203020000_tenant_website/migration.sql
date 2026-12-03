CREATE TABLE "TenantWebsite" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "domain" TEXT,
    "subdomain" TEXT,
    "domainVerificationToken" TEXT,
    "domainVerifiedAt" TIMESTAMP(3),
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "siteName" TEXT,
    "logoUrl" TEXT,
    "primaryColor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantWebsite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantWebsite_tenantId_key" ON "TenantWebsite"("tenantId");
CREATE UNIQUE INDEX "TenantWebsite_domain_key" ON "TenantWebsite"("domain");
CREATE UNIQUE INDEX "TenantWebsite_subdomain_key" ON "TenantWebsite"("subdomain");

ALTER TABLE "TenantWebsite" ADD CONSTRAINT "TenantWebsite_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
