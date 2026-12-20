# Real Estate AI Backend

A single-package NestJS backend using npm, PostgreSQL 17, and Prisma 7.

## Requirements

- Node.js 22 LTS
- npm 10+
- Docker Desktop

## Start development

```powershell
npm install
docker compose up -d
npm run db:migrate
npm run dev
```

The API uses the port configured in `.env` (currently `3030`):

- `GET /api/v1/health/live`
- `GET /api/v1/health/ready`

## Commands

```powershell
npm run dev             # API with Nest compiler watch mode
npm run dev:worker      # Lightweight worker shell
npm run build           # Generate Prisma client and compile
npm run start           # Run compiled API
npm run start:worker    # Run compiled worker
npm run typecheck
npm test
npm run db:generate
npm run db:migrate
npm run db:studio
```

Prisma owns its schema and migrations under `prisma/`. Generated client code is
written to `src/generated/`, is not committed, and is regenerated automatically
before development, type-checking, and builds.

## Accounts and CRM

There is no public registration endpoint. Create the first platform admin with
`npm run admin:create` after setting `PLATFORM_ADMIN_NAME`,
`PLATFORM_ADMIN_EMAIL`, and `PLATFORM_ADMIN_PASSWORD` in the environment.
An authenticated platform admin can create and manage agents at
`/api/v1/admin/agents`. Agent status changes revoke refresh sessions in the
same database transaction. Revoked sessions cannot use their access tokens.

Agents can change their own password with `POST /api/v1/auth/change-password`
using their bearer token and a JSON body such as
`{ "currentPassword": "old password", "newPassword": "new password" }`.
The new password must be 8–128 characters. A successful request returns 204
and revokes all sessions, so the agent must sign in again. An incorrect current
password returns 401 without changing the password.

Authenticated agents can create, list, search, read, update, and delete their
own clients at `/api/v1/clients`. Client ownership always comes from the access
token. Client deletion is permanent when unreferenced; foreign keys prevent
deleting a client linked to another CRM record. Collection responses use
`{ items, pagination }`, with `pageSize` capped at 100.

The agent API also includes `/api/v1/properties`, `/api/v1/requirements`,
`/api/v1/activities`, `/api/v1/visits`, and `/api/v1/deals`. Property deletion
uses `POST /api/v1/properties/:id/archive`. Prices and commissions are sent
as whole NPR strings. Property land areas are supplied as
`{ "value": "4", "unit": "AANA" }` and stored in integer square millimeters
alongside the original value and unit. Buyer requirement area filters use
square meter decimal strings. Money and land normalization avoid JavaScript
floating point calculations.

All foreign links to agent data use compound keys with `agentId`. The database
rejects cross-agent references. Visit and deal requirement links also enforce
the same client in PostgreSQL. Run `npm test` for fast ownership and unit tests.

For HTTP isolation tests, use a dedicated migrated PostgreSQL database and set
`TEST_DATABASE_URL` before running `npm run test:integration`. The test creates
temporary agents and removes their records afterward. Do not point this test
at the application database.

## Property image uploads

Set `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_PUBLIC_KEY`, and
`IMAGEKIT_URL_ENDPOINT` in `.env`. The private key stays on the API server.
An authenticated agent can attach up to five images to a property they own:

1. Call `POST /api/v1/properties/:propertyId/images/upload-auth`. The response
   contains ImageKit's `uploadUrl`, `publicKey`, `token`, `expire`, `signature`,
   and the required `folder` and `useUniqueFileName` upload options. New uploads
   use `/properties/{agent id}/{property code}/{fileName}`. A property needs
   a code made of letters, numbers, dots, dashes, or underscores before upload.
2. Upload the image directly from the browser to `uploadUrl` as multipart form
   data. Send the file as `file`, its name as `fileName`, and all the returned
   authentication and upload options. Keep the `fileId` from ImageKit's response.
3. Call `POST /api/v1/properties/:propertyId/images` with
   `{ "fileId": "<ImageKit fileId>" }`. The API checks the file with ImageKit,
   verifies its property folder and image type, then stores its actual file path
   (including its file name), MIME type, and size. This call can be retried.

`GET /api/v1/properties/:propertyId/images` lists the saved file names and CDN
URLs in gallery order. The first image becomes the cover. All three endpoints
require the agent's access token and ownership of the property.
Existing images keep their saved paths if a property code changes; new uploads
use the current code. Images uploaded under the earlier agent-ID/property-ID or
email/code folders remain accessible without moving files.

## Website logo uploads

An authenticated agent can upload a logo after creating their tenant website:

1. Call `POST /api/v1/tenant-website/logo/upload-auth` for ImageKit upload
   credentials and the website-specific `folder`.
2. Upload the image directly to ImageKit using the returned options, as with
   property images. Keep the `fileId` from ImageKit's response.
3. Call `POST /api/v1/tenant-website/logo` with
   `{ "fileId": "<ImageKit fileId>" }`. The API verifies the file and its folder,
   then saves its CDN URL to the website's `logoUrl` field. The response contains
   `{ "logoUrl": "..." }`.

The saved logo URL is included in the agent's website response and the public
website response.

## Website social links

`POST /api/v1/tenant-website` and `PATCH /api/v1/tenant-website` accept optional
`facebookUrl`, `tiktokUrl`, `instagramUrl`, `youtubeUrl`, `xUrl`, and
`whatsappUrl` fields.
Each must be an HTTPS URL when provided. Omit a field to leave it unchanged on
update, or set it to `null` to remove a saved link. The links appear in the
agent's website response and `GET /api/v1/public/tenant-website`.

## Website footer and contact numbers

The same create and update endpoints accept optional `footerText` (up to 1,000
characters) and `phoneNumbers` (an array of up to three nonempty strings, each
up to 40 characters). Set `footerText` to `null` or `phoneNumbers` to `[]` to
clear them. Both fields appear in the agent's and public website responses.

## Remaining backend work

The deterministic matching endpoint and the large Excel import pipeline are
not implemented yet. The import pipeline still needs object storage, BullMQ,
Redis, workbook streaming, staged rows, mapping review, and deduplication.
Rate limiting, audit records, and production database performance checks also
remain. No AI or LLM integration is included.
