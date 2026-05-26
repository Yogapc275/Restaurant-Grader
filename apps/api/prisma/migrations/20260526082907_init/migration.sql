-- CreateEnum
CREATE TYPE "ScanStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'partial');

-- CreateEnum
CREATE TYPE "AnalyzerName" AS ENUM ('gbp', 'reviews', 'competitors', 'website', 'seo', 'ordering');

-- CreateEnum
CREATE TYPE "AnalyzerStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'timeout');

-- CreateEnum
CREATE TYPE "FindingSeverity" AS ENUM ('critical', 'warning', 'info');

-- CreateEnum
CREATE TYPE "FindingCategory" AS ENUM ('gbp', 'reviews', 'seo', 'ordering');

-- CreateTable
CREATE TABLE "scans" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "status" "ScanStatus" NOT NULL DEFAULT 'pending',
    "submittedByEmail" TEXT,
    "submittedByIp" TEXT,
    "scoreVersion" TEXT NOT NULL,
    "overallScore" INTEGER,
    "gbpScore" INTEGER,
    "reviewsScore" INTEGER,
    "seoScore" INTEGER,
    "orderingScore" INTEGER,
    "shareSlug" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "narrativeMd" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scan_analyzer_runs" (
    "id" TEXT NOT NULL,
    "scanId" TEXT NOT NULL,
    "analyzer" "AnalyzerName" NOT NULL,
    "status" "AnalyzerStatus" NOT NULL DEFAULT 'pending',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "rawPayload" JSONB,
    "costUsdCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scan_analyzer_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scan_findings" (
    "id" TEXT NOT NULL,
    "scanId" TEXT NOT NULL,
    "severity" "FindingSeverity" NOT NULL,
    "category" "FindingCategory" NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "estimatedImpactUsdMonthly" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scan_findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scan_competitors" (
    "id" TEXT NOT NULL,
    "scanId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rating" DECIMAL(2,1),
    "reviewCount" INTEGER,
    "distanceMeters" INTEGER NOT NULL,
    "hasDirectOrdering" BOOLEAN,
    "gbpCompletenessScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scan_competitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "place_cache" (
    "placeId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "place_cache_pkey" PRIMARY KEY ("placeId","source")
);

-- CreateTable
CREATE TABLE "pagespeed_cache" (
    "urlHash" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pagespeed_cache_pkey" PRIMARY KEY ("urlHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "scans_shareSlug_key" ON "scans"("shareSlug");

-- CreateIndex
CREATE INDEX "scans_placeId_createdAt_idx" ON "scans"("placeId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "scans_shareSlug_idx" ON "scans"("shareSlug");

-- CreateIndex
CREATE UNIQUE INDEX "scan_analyzer_runs_scanId_analyzer_key" ON "scan_analyzer_runs"("scanId", "analyzer");

-- AddForeignKey
ALTER TABLE "scan_analyzer_runs" ADD CONSTRAINT "scan_analyzer_runs_scanId_fkey" FOREIGN KEY ("scanId") REFERENCES "scans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_findings" ADD CONSTRAINT "scan_findings_scanId_fkey" FOREIGN KEY ("scanId") REFERENCES "scans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_competitors" ADD CONSTRAINT "scan_competitors_scanId_fkey" FOREIGN KEY ("scanId") REFERENCES "scans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
