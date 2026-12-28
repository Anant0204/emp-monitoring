-- Attendance correction: a request (or an admin edit) to fix the clock in / clock out of one day.
-- The attendance changes only when the request is approved. Old values are kept in `beforeSnapshot`.
-- Also adds `statusOverride` to attendance (FULL / HALF / ABSENT set by an approved correction).
-- Only needed if you do not run `npx prisma db push`.

ALTER TABLE `attendance` ADD COLUMN `statusOverride` VARCHAR(191) NULL;

CREATE TABLE IF NOT EXISTS `attendance_corrections` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `employeeId` VARCHAR(191) NOT NULL,
  `date` DATE NOT NULL,
  `clockIn` DATETIME(3) NOT NULL,
  `clockOut` DATETIME(3) NOT NULL,
  `dayStatus` VARCHAR(191) NULL,
  `reason` TEXT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
  `source` VARCHAR(191) NOT NULL DEFAULT 'REQUEST',
  `beforeSnapshot` TEXT NULL,
  `reviewedById` VARCHAR(191) NULL,
  `reviewedByName` VARCHAR(191) NULL,
  `reviewedAt` DATETIME(3) NULL,
  `reviewNote` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `attendance_corrections_organizationId_status_idx`(`organizationId`, `status`),
  INDEX `attendance_corrections_employeeId_date_idx`(`employeeId`, `date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `attendance_corrections` ADD CONSTRAINT `attendance_corrections_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `attendance_corrections` ADD CONSTRAINT `attendance_corrections_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
