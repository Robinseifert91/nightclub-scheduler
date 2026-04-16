-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('MINIJOB', 'FEST');

-- CreateEnum
CREATE TYPE "WeekendPreference" AS ENUM ('NONE', 'MAX_ONE', 'PREFER_SAT', 'PREFER_SUN');

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "excludeOnHoliday" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "requiredStaffHoliday" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "requiredStaffNormal" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "employmentType" "EmploymentType" NOT NULL DEFAULT 'MINIJOB',
ADD COLUMN     "maxShiftsPerWeek" INTEGER,
ADD COLUMN     "minShiftsPerWeek" INTEGER,
ADD COLUMN     "pairWith" TEXT[],
ADD COLUMN     "weekendPreference" "WeekendPreference" NOT NULL DEFAULT 'NONE';

-- CreateTable
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "state" TEXT,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Holiday_date_idx" ON "Holiday"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Holiday_date_state_key" ON "Holiday"("date", "state");
