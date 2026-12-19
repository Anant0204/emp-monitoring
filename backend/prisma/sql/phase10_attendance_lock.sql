-- Attendance month lock: a locked month is saved as a snapshot per person.
-- Only needed if you do not run `npx prisma db push`.

CREATE TABLE IF NOT EXISTS `attendance_locks` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `month` VARCHAR(191) NOT NULL,
  `meta` TEXT NOT NULL,
  `lockedById` VARCHAR(191) NULL,
  `lockedByName` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `attendance_locks_organizationId_month_key`(`organizationId`, `month`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_snapshots` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `month` VARCHAR(191) NOT NULL,
  `employeeId` VARCHAR(191) NOT NULL,
  `data` LONGTEXT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `attendance_snapshots_organizationId_month_employeeId_key`(`organizationId`, `month`, `employeeId`),
  INDEX `attendance_snapshots_organizationId_month_idx`(`organizationId`, `month`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `attendance_locks` ADD CONSTRAINT `attendance_locks_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `attendance_snapshots` ADD CONSTRAINT `attendance_snapshots_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `attendance_snapshots` ADD CONSTRAINT `attendance_snapshots_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
