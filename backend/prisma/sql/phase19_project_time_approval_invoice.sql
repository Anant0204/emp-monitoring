-- Project time approval (draft, submitted, approved, rejected) and the invoice that bills the time.
-- Run phase18_project_time_entries.sql first. Only needed if you do not run `npx prisma db push`.

ALTER TABLE `project_time_entries` ADD COLUMN `invoiceId` VARCHAR(191) NULL,
    ADD COLUMN `reviewNote` TEXT NULL,
    ADD COLUMN `reviewedAt` DATETIME(3) NULL,
    ADD COLUMN `reviewedById` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'DRAFT';

CREATE INDEX `project_time_entries_invoiceId_idx` ON `project_time_entries`(`invoiceId`);

CREATE INDEX `project_time_entries_organizationId_status_idx` ON `project_time_entries`(`organizationId`, `status`);

ALTER TABLE `project_time_entries` ADD CONSTRAINT `project_time_entries_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
