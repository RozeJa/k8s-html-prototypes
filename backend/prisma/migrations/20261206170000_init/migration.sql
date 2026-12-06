-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PrototypeState" AS ENUM ('AKTIVNI', 'SMAZANY');

-- CreateEnum
CREATE TYPE "Action" AS ENUM ('NOVY_PROTOTYP', 'NOVA_VERZE', 'NAVRAT_VERZE', 'SMAZANI');

-- CreateEnum
CREATE TYPE "Outcome" AS ENUM ('USPECH', 'NEUSPECH');

-- CreateTable
CREATE TABLE "Prototype" (
    "id" UUID NOT NULL,
    "subdomain" TEXT NOT NULL,
    "state" "PrototypeState" NOT NULL DEFAULT 'AKTIVNI',
    "currentVersionId" UUID,
    "lastVersionNumber" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Prototype_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Version" (
    "id" UUID NOT NULL,
    "prototypeId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "description" VARCHAR(500),
    "sizeBytes" BIGINT NOT NULL,
    "fileCount" INTEGER NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoryEntry" (
    "id" UUID NOT NULL,
    "time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user" TEXT NOT NULL,
    "prototypeId" UUID NOT NULL,
    "subdomain" TEXT NOT NULL,
    "action" "Action" NOT NULL,
    "versionNumber" INTEGER,
    "outcome" "Outcome" NOT NULL,
    "error" TEXT,

    CONSTRAINT "HistoryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Prototype_currentVersionId_key" ON "Prototype"("currentVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "Version_prototypeId_number_key" ON "Version"("prototypeId", "number");

-- CreateIndex
CREATE INDEX "HistoryEntry_time_idx" ON "HistoryEntry"("time");

-- CreateIndex
CREATE INDEX "HistoryEntry_subdomain_idx" ON "HistoryEntry"("subdomain");

-- AddForeignKey
ALTER TABLE "Prototype" ADD CONSTRAINT "Prototype_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "Version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Version" ADD CONSTRAINT "Version_prototypeId_fkey" FOREIGN KEY ("prototypeId") REFERENCES "Prototype"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoryEntry" ADD CONSTRAINT "HistoryEntry_prototypeId_fkey" FOREIGN KEY ("prototypeId") REFERENCES "Prototype"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

