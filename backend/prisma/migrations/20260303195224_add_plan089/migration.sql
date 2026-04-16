-- CreateTable
CREATE TABLE "Weekly089Plan" (
    "id" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "weekEnd" DATE NOT NULL,
    "status" "ScheduleStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "specialsText" TEXT,
    "infosText" TEXT,
    "vaText" TEXT,
    "birthdayText" TEXT,
    "startTimesText" TEXT,
    "changedStartTimesText" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Weekly089Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan089Assignment" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "rowKey" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan089Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Weekly089Plan_weekStart_key" ON "Weekly089Plan"("weekStart");

-- CreateIndex
CREATE INDEX "Plan089Assignment_planId_idx" ON "Plan089Assignment"("planId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan089Assignment_planId_rowKey_dayIndex_key" ON "Plan089Assignment"("planId", "rowKey", "dayIndex");

-- AddForeignKey
ALTER TABLE "Plan089Assignment" ADD CONSTRAINT "Plan089Assignment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Weekly089Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plan089Assignment" ADD CONSTRAINT "Plan089Assignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
