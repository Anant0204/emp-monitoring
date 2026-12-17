-- AI control: settings and usage log tables (MySQL).
-- Take a database backup first. Run this file ONCE, then run: npx prisma generate
-- It only creates two new tables; no existing table or data is changed.

CREATE TABLE `ai_settings` (
    `organizationId` VARCHAR(191) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `dailyQuestionLimit` INTEGER NOT NULL DEFAULT 50,
    `allowProductivity` BOOLEAN NOT NULL DEFAULT true,
    `allowAttendance` BOOLEAN NOT NULL DEFAULT true,
    `allowAppUsage` BOOLEAN NOT NULL DEFAULT true,
    `allowProjectsTasks` BOOLEAN NOT NULL DEFAULT true,
    `allowPayroll` BOOLEAN NOT NULL DEFAULT false,
    `allowLocation` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`organizationId`),
    CONSTRAINT `ai_settings_organizationId_fkey` FOREIGN KEY (`organizationId`)
        REFERENCES `organizations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ai_usage_logs` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `question` TEXT NOT NULL,
    `answer` LONGTEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'SUCCESS',
    `inputTokens` INTEGER NOT NULL DEFAULT 0,
    `outputTokens` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `ai_usage_logs_organizationId_createdAt_idx` (`organizationId`, `createdAt`),
    CONSTRAINT `ai_usage_logs_organizationId_fkey` FOREIGN KEY (`organizationId`)
        REFERENCES `organizations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
