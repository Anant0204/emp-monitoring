-- Project phases: Project -> Phase -> Task, with phase templates.
-- A task may have no phase (tasks made before phases existed). Deleting a phase keeps its tasks (phaseId becomes empty).
-- Only needed if you do not run `npx prisma db push`.

CREATE TABLE IF NOT EXISTS `phases` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `plannedHours` DOUBLE NULL,
  `startDate` DATE NULL,
  `dueDate` DATE NULL,
  `status` ENUM('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'NOT_STARTED',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `phases_projectId_sortOrder_idx`(`projectId`, `sortOrder`),
  INDEX `phases_organizationId_idx`(`organizationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `phases` ADD CONSTRAINT `phases_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `phases` ADD CONSTRAINT `phases_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `phase_templates` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `description` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `phase_templates_organizationId_idx`(`organizationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `phase_templates` ADD CONSTRAINT `phase_templates_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `phase_template_phases` (
  `id` VARCHAR(191) NOT NULL,
  `templateId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `plannedHours` DOUBLE NULL,
  `taskNames` TEXT NULL,
  INDEX `phase_template_phases_templateId_sortOrder_idx`(`templateId`, `sortOrder`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `phase_template_phases` ADD CONSTRAINT `phase_template_phases_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `phase_templates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `tasks` ADD COLUMN `phaseId` VARCHAR(191) NULL;
CREATE INDEX `tasks_phaseId_fkey` ON `tasks`(`phaseId`);
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_phaseId_fkey` FOREIGN KEY (`phaseId`) REFERENCES `phases`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
