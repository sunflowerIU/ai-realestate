CREATE TABLE "Inquiry" (
    "id" UUID NOT NULL,
    "agentId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "viewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Inquiry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Inquiry_contact_check" CHECK (NULLIF(BTRIM("email"), '') IS NOT NULL OR NULLIF(BTRIM("phone"), '') IS NOT NULL)
);

CREATE INDEX "Inquiry_agentId_viewedAt_createdAt_idx" ON "Inquiry"("agentId", "viewedAt", "createdAt");
CREATE INDEX "Inquiry_agentId_createdAt_idx" ON "Inquiry"("agentId", "createdAt");
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
