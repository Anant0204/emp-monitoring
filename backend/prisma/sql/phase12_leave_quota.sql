-- Leave quota: how many days of each leave type an employee gets per year (Jan - Dec).
-- employeeId NULL = company default for everyone; a value = that employee's own quota.
-- Only needed if you do not run `npx prisma db push`.

CREATE TABLE IF NOT EXISTS `leave_quotas` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `employeeId` VARCHAR(191) NULL,
  `leaveType` VARCHAR(191) NOT NULL,
  `daysPerYear` DOUBLE NOT NULL,
  `carryForward` BOOLEAN NOT NULL DEFAULT true,
  `startYear` INTEGER NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `leave_quotas_organizationId_idx`(`organizationId`),
  INDEX `leave_quotas_employeeId_idx`(`employeeId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `leave_quotas` ADD CONSTRAINT `leave_quotas_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `leave_quotas` ADD CONSTRAINT `leave_quotas_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
