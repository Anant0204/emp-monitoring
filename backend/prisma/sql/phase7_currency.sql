-- Phase 7: organization currency + conversion log. Not needed if you ran `npx prisma db push`.
ALTER TABLE `organizations` ADD COLUMN `currency` VARCHAR(191) NOT NULL DEFAULT 'INR';

CREATE TABLE `currency_changes` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `fromCurrency` VARCHAR(191) NOT NULL,
  `toCurrency` VARCHAR(191) NOT NULL,
  `rate` DOUBLE NOT NULL,
  `changedById` VARCHAR(191) NULL,
  `changedByName` VARCHAR(191) NULL,
  `details` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `currency_changes_organizationId_createdAt_idx`(`organizationId`, `createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `currency_changes` ADD CONSTRAINT `currency_changes_organizationId_fkey`
  FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
