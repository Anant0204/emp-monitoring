-- Project time: one table for timer, agent and hand-typed time (project, phase, task, date, hours, billable).
-- It starts empty: older time is not copied.
-- Run phase16_project_phases.sql first. Only needed if you do not run `npx prisma db push`.

CREATE TABLE IF NOT EXISTS `project_time_entries` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NULL,
    `phaseId` VARCHAR(191) NULL,
    `taskId` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `startTime` DATETIME(3) NULL,
    `endTime` DATETIME(3) NULL,
    `duration` INTEGER NOT NULL,
    `description` TEXT NULL,
    `billable` BOOLEAN NOT NULL DEFAULT true,
    `source` ENUM('TIMER', 'AGENT', 'MANUAL') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    INDEX `project_time_entries_organizationId_date_idx`(`organizationId`, `date`),
    INDEX `project_time_entries_employeeId_date_idx`(`employeeId`, `date`),
    INDEX `project_time_entries_projectId_date_idx`(`projectId`, `date`),
    INDEX `project_time_entries_phaseId_idx`(`phaseId`),
    INDEX `project_time_entries_taskId_idx`(`taskId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `project_time_entries` ADD CONSTRAINT `project_time_entries_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `project_time_entries` ADD CONSTRAINT `project_time_entries_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `project_time_entries` ADD CONSTRAINT `project_time_entries_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `project_time_entries` ADD CONSTRAINT `project_time_entries_phaseId_fkey` FOREIGN KEY (`phaseId`) REFERENCES `phases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `project_time_entries` ADD CONSTRAINT `project_time_entries_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `tasks`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
