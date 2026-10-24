-- AlterTable
ALTER TABLE "institutes" ADD COLUMN "district" VARCHAR(50) NOT NULL DEFAULT 'Kishoreganj',
ADD COLUMN "division" VARCHAR(50) NOT NULL DEFAULT 'Dhaka';

-- CreateIndex
CREATE INDEX "institutes_division_idx" ON "institutes"("division");

-- CreateIndex
CREATE INDEX "institutes_district_idx" ON "institutes"("district");

-- CreateIndex
CREATE INDEX "institutes_division_district_idx" ON "institutes"("division", "district");
