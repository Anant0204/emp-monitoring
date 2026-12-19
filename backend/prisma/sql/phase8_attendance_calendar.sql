-- Phase 8: paid/unpaid + half-day leave and company holidays. Not needed if you ran `npx prisma db push`.
ALTER TABLE `time_offs`
  ADD COLUMN `isPaid` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `halfDay` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `halfDayPeriod` VARCHAR(191) NULL;

CREATE TABLE `holidays` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `date` DATE NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `isPaid` BOOLEAN NOT NULL DEFAULT true,
  `createdById` VARCHAR(191) NULL,
  `createdByName` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `holidays_organizationId_date_key`(`organizationId`, `date`),
  INDEX `holidays_organizationId_date_idx`(`organizationId`, `date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `holidays` ADD CONSTRAINT `holidays_organizationId_fkey`
  FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
