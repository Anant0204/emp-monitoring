-- AI auto summary setting (MySQL). Run ONCE, then run: npx prisma generate
-- Not needed if you already ran "npx prisma db push". It only creates one new table.

CREATE TABLE `ai_summary_settings` (
    `organizationId` VARCHAR(191) NOT NULL,
    `frequency` VARCHAR(191) NOT NULL DEFAULT 'OFF',
    `lastRunKey` VARCHAR(191) NOT NULL DEFAULT '',
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`organizationId`),
    CONSTRAINT `ai_summary_settings_organizationId_fkey` FOREIGN KEY (`organizationId`)
        REFERENCES `organizations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
