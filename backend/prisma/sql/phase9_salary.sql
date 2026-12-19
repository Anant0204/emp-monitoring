-- Phase 9: salary structures, payroll rules (PF, ESIC) and saved payslips. Not needed if you ran `npx prisma db push`.
CREATE TABLE `payroll_settings` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `pfEmployeeRate` DOUBLE NOT NULL DEFAULT 12,
  `pfEmployerRate` DOUBLE NOT NULL DEFAULT 12,
  `pfWageCeiling` DOUBLE NOT NULL DEFAULT 15000,
  `pfCeilingOn` BOOLEAN NOT NULL DEFAULT true,
  `esicEmployeeRate` DOUBLE NOT NULL DEFAULT 0.75,
  `esicEmployerRate` DOUBLE NOT NULL DEFAULT 3.25,
  `esicGrossLimit` DOUBLE NOT NULL DEFAULT 21000,
  `updatedById` VARCHAR(191) NULL,
  `updatedByName` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `payroll_settings_organizationId_key`(`organizationId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `salary_structures` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `employeeId` VARCHAR(191) NOT NULL,
  `effectiveFrom` DATE NOT NULL,
  `basic` DOUBLE NOT NULL DEFAULT 0,
  `hra` DOUBLE NOT NULL DEFAULT 0,
  `conveyance` DOUBLE NOT NULL DEFAULT 0,
  `medical` DOUBLE NOT NULL DEFAULT 0,
  `specialAllowance` DOUBLE NOT NULL DEFAULT 0,
  `customEarnings` TEXT NULL,
  `pfAuto` BOOLEAN NOT NULL DEFAULT true,
  `pfEmployee` DOUBLE NOT NULL DEFAULT 0,
  `esicAuto` BOOLEAN NOT NULL DEFAULT true,
  `esicEmployee` DOUBLE NOT NULL DEFAULT 0,
  `professionalTax` DOUBLE NOT NULL DEFAULT 0,
  `tds` DOUBLE NOT NULL DEFAULT 0,
  `customDeductions` TEXT NULL,
  `createdById` VARCHAR(191) NULL,
  `createdByName` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `salary_structures_employeeId_effectiveFrom_key`(`employeeId`, `effectiveFrom`),
  INDEX `salary_structures_organizationId_employeeId_idx`(`organizationId`, `employeeId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payslips` (
  `id` VARCHAR(191) NOT NULL,
  `organizationId` VARCHAR(191) NOT NULL,
  `employeeId` VARCHAR(191) NOT NULL,
  `period` VARCHAR(191) NOT NULL,
  `currency` VARCHAR(191) NOT NULL DEFAULT 'INR',
  `payableDays` DOUBLE NOT NULL DEFAULT 0,
  `workingDays` INTEGER NOT NULL DEFAULT 0,
  `grossEarned` DOUBLE NOT NULL DEFAULT 0,
  `totalDeductions` DOUBLE NOT NULL DEFAULT 0,
  `netPay` DOUBLE NOT NULL DEFAULT 0,
  `details` TEXT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'FINALIZED',
  `finalizedById` VARCHAR(191) NULL,
  `finalizedByName` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `payslips_organizationId_employeeId_period_key`(`organizationId`, `employeeId`, `period`),
  INDEX `payslips_organizationId_period_idx`(`organizationId`, `period`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `payroll_settings` ADD CONSTRAINT `payroll_settings_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `salary_structures` ADD CONSTRAINT `salary_structures_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `salary_structures` ADD CONSTRAINT `salary_structures_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `payslips` ADD CONSTRAINT `payslips_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `payslips` ADD CONSTRAINT `payslips_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
