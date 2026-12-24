CREATE TYPE "AgendaVisibility" AS ENUM ('PUBLIC', 'PRIVATE', 'SUPERVISORS');
ALTER TABLE "AgendaEventSeries" ADD COLUMN "visibility" "AgendaVisibility" NOT NULL DEFAULT 'PUBLIC';

CREATE TABLE "AgendaEventBanner" (
  "seriesId" TEXT PRIMARY KEY REFERENCES "AgendaEventSeries"("id") ON DELETE CASCADE,
  "dataUrl" TEXT NOT NULL
);

CREATE TABLE "AgendaMemberGroup" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "memberIds" TEXT[] NOT NULL,
  UNIQUE ("organizationId", "name")
);

INSERT INTO "AccessProfilePermission" ("profileId", "permissionKey")
SELECT profile.id, permission.key
FROM "AccessProfile" AS profile
CROSS JOIN (VALUES ('agenda.privacidade.supervisionar'), ('agenda.grupos.gerenciar')) AS permission(key)
WHERE profile."factoryKey" = 'PASTOR'
ON CONFLICT ("profileId", "permissionKey") DO NOTHING;
