-- OSSG baseline. PostGIS is needed for the boundary table's geometry column.
CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "OssgRole" AS ENUM ('CLEARANCE_CHARTING', 'CLEARANCE_OFFICER', 'ZONAL_OFFICER', 'EXAMINATION_OFFICER', 'REVOCATION_OFFICER_1', 'REVOCATION_OFFICER_2', 'DIRECTOR_CADASTRAL', 'SURVEYOR_GENERAL');

-- CreateEnum
CREATE TYPE "OssgAreaLevel" AS ENUM ('STATE', 'LGA', 'LCDA', 'WARD');

-- CreateEnum
CREATE TYPE "OssgSeries" AS ENUM ('CLEARANCE', 'REGULARIZATION');

-- CreateEnum
CREATE TYPE "OssgCaseService" AS ENUM ('REGULARIZATION', 'REVOCATION');

-- CreateEnum
CREATE TYPE "OssgCaseStage" AS ENUM ('ZONAL', 'EXAMINATION', 'SURVEYOR_GENERAL', 'SIGNED', 'REVOCATION_1', 'REVOCATION_2', 'DIRECTOR_CADASTRAL');

-- CreateEnum
CREATE TYPE "OssgClearanceStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'QUERIED', 'APPROVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "OssgClearanceSource" AS ENUM ('DIRECT', 'SURFBOARD');

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "replacedBy" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nigeria_ward_admin_boundaries" (
    "id" SERIAL NOT NULL,
    "geom" geometry,
    "wardname" VARCHAR(112),
    "lganame" VARCHAR(44),
    "statename" VARCHAR(22),
    "Shape_Leng" DOUBLE PRECISION,
    "Shape_Area" DOUBLE PRECISION,
    "lcdaname" VARCHAR(254),

    CONSTRAINT "nigeria_ward_admin_boundaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgOfficer" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT,
    "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false,
    "directRoute" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerifiedVia" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OssgOfficer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgOfficerRole" (
    "officerId" TEXT NOT NULL,
    "role" "OssgRole" NOT NULL,

    CONSTRAINT "OssgOfficerRole_pkey" PRIMARY KEY ("officerId","role")
);

-- CreateTable
CREATE TABLE "OssgAdminArea" (
    "id" TEXT NOT NULL,
    "level" "OssgAreaLevel" NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "stateId" TEXT NOT NULL,
    "parentId" TEXT,
    "abbreviation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OssgAdminArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgOfficerArea" (
    "officerId" TEXT NOT NULL,
    "role" "OssgRole" NOT NULL,
    "areaId" TEXT NOT NULL,

    CONSTRAINT "OssgOfficerArea_pkey" PRIMARY KEY ("role","areaId")
);

-- CreateTable
CREATE TABLE "OssgSetting" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'lagos',
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "value" JSONB NOT NULL,
    "createdById" TEXT,
    "createdByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgAuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT NOT NULL,
    "actorRoles" TEXT[],
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgPillar" (
    "id" TEXT NOT NULL,
    "stateId" TEXT NOT NULL,
    "series" "OssgSeries" NOT NULL,
    "counter" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "aliases" TEXT[],
    "crs" TEXT NOT NULL,
    "easting" DOUBLE PRECISION NOT NULL,
    "northing" DOUBLE PRECISION NOT NULL,
    "freedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OssgPillar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgPillarUse" (
    "planRef" TEXT NOT NULL,
    "pillarId" TEXT NOT NULL,

    CONSTRAINT "OssgPillarUse_pkey" PRIMARY KEY ("planRef","pillarId")
);

-- CreateTable
CREATE TABLE "OssgPlanNumber" (
    "id" TEXT NOT NULL,
    "stateId" TEXT NOT NULL,
    "series" "OssgSeries" NOT NULL,
    "counter" INTEGER NOT NULL,
    "number" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "planRef" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgPlanNumber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgNumberCounter" (
    "stateId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "next" INTEGER NOT NULL,

    CONSTRAINT "OssgNumberCounter_pkey" PRIMARY KEY ("stateId","kind")
);

-- CreateTable
CREATE TABLE "OssgNotification" (
    "id" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgCase" (
    "id" TEXT NOT NULL,
    "service" "OssgCaseService" NOT NULL DEFAULT 'REGULARIZATION',
    "stateId" TEXT NOT NULL,
    "stage" "OssgCaseStage" NOT NULL DEFAULT 'ZONAL',
    "returned" BOOLEAN NOT NULL DEFAULT false,
    "nameOnPlan" TEXT NOT NULL,
    "location" TEXT,
    "areaId" TEXT NOT NULL,
    "crs" TEXT NOT NULL,
    "corners" JSONB NOT NULL,
    "areaSqm" DOUBLE PRECISION NOT NULL,
    "pillarLabels" TEXT[],
    "planNumber" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OssgCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgOfflinePillar" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "stateId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "labelKey" TEXT NOT NULL,
    "crs" TEXT NOT NULL,
    "easting" DOUBLE PRECISION NOT NULL,
    "northing" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "OssgOfflinePillar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgCaseEvent" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "stage" "OssgCaseStage" NOT NULL,
    "comment" TEXT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgCaseEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgDocument" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "uploadedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgVerification" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "caseVersion" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "problems" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgSignature" (
    "id" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "imageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "retiredAt" TIMESTAMP(3),
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgSignature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgSignedDocument" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "planNumber" TEXT,
    "nameOnPlan" TEXT NOT NULL,
    "areaSqm" DOUBLE PRECISION NOT NULL,
    "crs" TEXT NOT NULL,
    "corners" JSONB NOT NULL,
    "signatureId" TEXT NOT NULL,
    "signatureSha256" TEXT NOT NULL,
    "signatoryName" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "signedById" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifyUrl" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "sourceSha256" TEXT NOT NULL,

    CONSTRAINT "OssgSignedDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgClearance" (
    "id" TEXT NOT NULL,
    "source" "OssgClearanceSource" NOT NULL DEFAULT 'DIRECT',
    "stateId" TEXT,
    "status" "OssgClearanceStatus" NOT NULL DEFAULT 'DRAFT',
    "number" TEXT,
    "surconNumber" TEXT NOT NULL,
    "surveyorName" TEXT,
    "surveyorEmail" TEXT,
    "surveyorCompany" TEXT,
    "surveyorPhone" TEXT,
    "receiptSha256" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "approvedAt" TIMESTAMP(3),
    "clearanceFee" DOUBLE PRECISION,
    "chartingFee" DOUBLE PRECISION,
    "feeVersion" INTEGER,
    "toleranceVersion" INTEGER,
    "numberingVersion" INTEGER,
    "surveyorUserId" TEXT,
    "layoutPlanId" TEXT,
    "layoutSnapshot" JSONB,
    "submittedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closedReason" TEXT,
    "closedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OssgClearance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgClearanceApproval" (
    "id" TEXT NOT NULL,
    "clearanceId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "officerName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "OssgClearanceApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgClearanceQuery" (
    "id" TEXT NOT NULL,
    "clearanceId" TEXT NOT NULL,
    "raisedByRole" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "officerName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),
    "answerText" TEXT,

    CONSTRAINT "OssgClearanceQuery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgClearancePayment" (
    "id" TEXT NOT NULL,
    "clearanceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "rrr" TEXT NOT NULL,
    "amountDue" DOUBLE PRECISION NOT NULL,
    "amountPaid" DOUBLE PRECISION NOT NULL,
    "lasgReceiptUrl" TEXT NOT NULL,
    "remitaReceiptUrl" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgClearancePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgClearancePlan" (
    "id" TEXT NOT NULL,
    "clearanceId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "propertyType" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "crs" TEXT NOT NULL,
    "corners" JSONB NOT NULL,
    "picks" JSONB,
    "areaSqm" DOUBLE PRECISION NOT NULL,
    "areaId" TEXT NOT NULL,
    "pillarLabels" TEXT[],
    "planNumber" TEXT,
    "allKnown" BOOLEAN NOT NULL DEFAULT false,
    "surfboardPlanId" TEXT,
    "snapshot" JSONB,
    "previousPlanNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgClearancePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OssgClearanceFile" (
    "id" TEXT NOT NULL,
    "clearanceId" TEXT NOT NULL,
    "planId" TEXT,
    "kind" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "uploadedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OssgClearanceFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_familyId_idx" ON "RefreshToken"("familyId");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_platform_idx" ON "RefreshToken"("userId", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_platform_idx" ON "PasswordResetToken"("userId", "platform");

-- CreateIndex
CREATE INDEX "LoginAttempt_identifier_createdAt_idx" ON "LoginAttempt"("identifier", "createdAt");

-- CreateIndex
CREATE INDEX "sidx_nigeria_ward_admin_boundaries_geom" ON "nigeria_ward_admin_boundaries" USING GIST ("geom");

-- CreateIndex
CREATE UNIQUE INDEX "OssgOfficer_email_key" ON "OssgOfficer"("email");

-- CreateIndex
CREATE UNIQUE INDEX "OssgAdminArea_key_key" ON "OssgAdminArea"("key");

-- CreateIndex
CREATE INDEX "OssgAdminArea_parentId_idx" ON "OssgAdminArea"("parentId");

-- CreateIndex
CREATE INDEX "OssgAdminArea_stateId_level_idx" ON "OssgAdminArea"("stateId", "level");

-- CreateIndex
CREATE INDEX "OssgOfficerArea_officerId_idx" ON "OssgOfficerArea"("officerId");

-- CreateIndex
CREATE UNIQUE INDEX "OssgSetting_scope_key_version_key" ON "OssgSetting"("scope", "key", "version");

-- CreateIndex
CREATE INDEX "OssgAuditLog_createdAt_idx" ON "OssgAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "OssgAuditLog_entity_entityId_idx" ON "OssgAuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "OssgAuditLog_actorId_idx" ON "OssgAuditLog"("actorId");

-- CreateIndex
CREATE INDEX "OssgPillar_stateId_crs_easting_northing_idx" ON "OssgPillar"("stateId", "crs", "easting", "northing");

-- CreateIndex
CREATE UNIQUE INDEX "OssgPillar_stateId_label_key" ON "OssgPillar"("stateId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "OssgPillar_stateId_series_counter_key" ON "OssgPillar"("stateId", "series", "counter");

-- CreateIndex
CREATE INDEX "OssgPillarUse_pillarId_idx" ON "OssgPillarUse"("pillarId");

-- CreateIndex
CREATE UNIQUE INDEX "OssgPlanNumber_planRef_key" ON "OssgPlanNumber"("planRef");

-- CreateIndex
CREATE UNIQUE INDEX "OssgPlanNumber_stateId_number_key" ON "OssgPlanNumber"("stateId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "OssgPlanNumber_stateId_series_counter_key" ON "OssgPlanNumber"("stateId", "series", "counter");

-- CreateIndex
CREATE INDEX "OssgNotification_officerId_createdAt_idx" ON "OssgNotification"("officerId", "createdAt");

-- CreateIndex
CREATE INDEX "OssgNotification_officerId_readAt_idx" ON "OssgNotification"("officerId", "readAt");

-- CreateIndex
CREATE INDEX "OssgCase_stage_areaId_idx" ON "OssgCase"("stage", "areaId");

-- CreateIndex
CREATE INDEX "OssgCase_service_createdAt_idx" ON "OssgCase"("service", "createdAt");

-- CreateIndex
CREATE INDEX "OssgOfflinePillar_stateId_crs_easting_northing_idx" ON "OssgOfflinePillar"("stateId", "crs", "easting", "northing");

-- CreateIndex
CREATE INDEX "OssgOfflinePillar_stateId_labelKey_idx" ON "OssgOfflinePillar"("stateId", "labelKey");

-- CreateIndex
CREATE UNIQUE INDEX "OssgOfflinePillar_caseId_position_key" ON "OssgOfflinePillar"("caseId", "position");

-- CreateIndex
CREATE INDEX "OssgCaseEvent_caseId_createdAt_idx" ON "OssgCaseEvent"("caseId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OssgDocument_caseId_kind_version_key" ON "OssgDocument"("caseId", "kind", "version");

-- CreateIndex
CREATE INDEX "OssgVerification_caseId_createdAt_idx" ON "OssgVerification"("caseId", "createdAt");

-- CreateIndex
CREATE INDEX "OssgSignature_officerId_retiredAt_idx" ON "OssgSignature"("officerId", "retiredAt");

-- CreateIndex
CREATE UNIQUE INDEX "OssgSignedDocument_publicId_key" ON "OssgSignedDocument"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "OssgSignedDocument_caseId_key" ON "OssgSignedDocument"("caseId");

-- CreateIndex
CREATE UNIQUE INDEX "OssgClearance_number_key" ON "OssgClearance"("number");

-- CreateIndex
CREATE UNIQUE INDEX "OssgClearance_receiptSha256_key" ON "OssgClearance"("receiptSha256");

-- CreateIndex
CREATE INDEX "OssgClearance_status_approvedAt_idx" ON "OssgClearance"("status", "approvedAt");

-- CreateIndex
CREATE INDEX "OssgClearance_createdById_status_idx" ON "OssgClearance"("createdById", "status");

-- CreateIndex
CREATE INDEX "OssgClearance_source_status_submittedAt_idx" ON "OssgClearance"("source", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "OssgClearance_surveyorUserId_status_idx" ON "OssgClearance"("surveyorUserId", "status");

-- CreateIndex
CREATE INDEX "OssgClearance_layoutPlanId_idx" ON "OssgClearance"("layoutPlanId");

-- CreateIndex
CREATE INDEX "OssgClearanceApproval_clearanceId_role_idx" ON "OssgClearanceApproval"("clearanceId", "role");

-- CreateIndex
CREATE INDEX "OssgClearanceQuery_clearanceId_answeredAt_idx" ON "OssgClearanceQuery"("clearanceId", "answeredAt");

-- CreateIndex
CREATE UNIQUE INDEX "OssgClearancePayment_rrr_key" ON "OssgClearancePayment"("rrr");

-- CreateIndex
CREATE INDEX "OssgClearancePayment_clearanceId_idx" ON "OssgClearancePayment"("clearanceId");

-- CreateIndex
CREATE INDEX "OssgClearancePlan_surfboardPlanId_idx" ON "OssgClearancePlan"("surfboardPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "OssgClearancePlan_clearanceId_position_key" ON "OssgClearancePlan"("clearanceId", "position");

-- CreateIndex
CREATE INDEX "OssgClearanceFile_clearanceId_planId_kind_idx" ON "OssgClearanceFile"("clearanceId", "planId", "kind");

-- AddForeignKey
ALTER TABLE "OssgOfficerRole" ADD CONSTRAINT "OssgOfficerRole_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "OssgOfficer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgAdminArea" ADD CONSTRAINT "OssgAdminArea_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "OssgAdminArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgOfficerArea" ADD CONSTRAINT "OssgOfficerArea_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "OssgOfficer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgOfficerArea" ADD CONSTRAINT "OssgOfficerArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "OssgAdminArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgPillarUse" ADD CONSTRAINT "OssgPillarUse_pillarId_fkey" FOREIGN KEY ("pillarId") REFERENCES "OssgPillar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgNotification" ADD CONSTRAINT "OssgNotification_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "OssgOfficer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgCase" ADD CONSTRAINT "OssgCase_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "OssgAdminArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgOfflinePillar" ADD CONSTRAINT "OssgOfflinePillar_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "OssgCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgCaseEvent" ADD CONSTRAINT "OssgCaseEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "OssgCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgDocument" ADD CONSTRAINT "OssgDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "OssgCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgVerification" ADD CONSTRAINT "OssgVerification_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "OssgCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgSignature" ADD CONSTRAINT "OssgSignature_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "OssgOfficer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgSignedDocument" ADD CONSTRAINT "OssgSignedDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "OssgCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgSignedDocument" ADD CONSTRAINT "OssgSignedDocument_signatureId_fkey" FOREIGN KEY ("signatureId") REFERENCES "OssgSignature"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearanceApproval" ADD CONSTRAINT "OssgClearanceApproval_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "OssgClearance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearanceQuery" ADD CONSTRAINT "OssgClearanceQuery_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "OssgClearance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearancePayment" ADD CONSTRAINT "OssgClearancePayment_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "OssgClearance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearancePlan" ADD CONSTRAINT "OssgClearancePlan_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "OssgClearance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearancePlan" ADD CONSTRAINT "OssgClearancePlan_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "OssgAdminArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearanceFile" ADD CONSTRAINT "OssgClearanceFile_clearanceId_fkey" FOREIGN KEY ("clearanceId") REFERENCES "OssgClearance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OssgClearanceFile" ADD CONSTRAINT "OssgClearanceFile_planId_fkey" FOREIGN KEY ("planId") REFERENCES "OssgClearancePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

