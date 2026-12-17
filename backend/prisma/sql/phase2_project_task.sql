-- Phase 2: project and task fields, task subtasks and comments (MySQL).
-- Take a database backup first. Run this file ONCE, then run: npx prisma generate
-- It only adds columns and tables; no existing data is changed or removed.

ALTER TABLE `projects`
    ADD COLUMN `clientName` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED') NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN `startDate` DATETIME(3) NULL,
    ADD COLUMN `dueDate` DATETIME(3) NULL,
    ADD COLUMN `managerId` VARCHAR(191) NULL,
    ADD INDEX `projects_managerId_fkey` (`managerId`),
    ADD CONSTRAINT `projects_managerId_fkey` FOREIGN KEY (`managerId`)
        REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `tasks`
    ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `estimatedHours` DOUBLE NULL,
    ADD COLUMN `createdById` VARCHAR(191) NULL,
    ADD INDEX `tasks_createdById_fkey` (`createdById`),
    ADD CONSTRAINT `tasks_createdById_fkey` FOREIGN KEY (`createdById`)
        REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `task_subtasks` (
    `id` VARCHAR(191) NOT NULL,
    `taskId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `isDone` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `task_subtasks_taskId_idx` (`taskId`),
    CONSTRAINT `task_subtasks_taskId_fkey` FOREIGN KEY (`taskId`)
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `task_comments` (
    `id` VARCHAR(191) NOT NULL,
    `taskId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `message` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `task_comments_taskId_idx` (`taskId`),
    INDEX `task_comments_authorId_idx` (`authorId`),
    CONSTRAINT `task_comments_taskId_fkey` FOREIGN KEY (`taskId`)
        REFERENCES `tasks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `task_comments_authorId_fkey` FOREIGN KEY (`authorId`)
        REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
