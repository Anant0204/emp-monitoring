-- Invoices made from approved project time: items, tax / discount, sent and paid details.
-- Time that is already on an invoice is marked on project_time_logs.invoiceId so it is never billed twice.
-- Only needed if you do not run `npx prisma db push`.

ALTER TABLE `invoices`
  MODIFY COLUMN `status` ENUM('DRAFT', 'SENT', 'PENDING', 'PAID', 'OVERDUE', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN `projectId` VARCHAR(191) NULL,
  ADD COLUMN `periodStart` DATE NULL,
  ADD COLUMN `periodEnd` DATE NULL,
  ADD COLUMN `subtotal` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `taxPercent` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `taxAmount` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `discount` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `sentAt` DATETIME(3) NULL,
  ADD COLUMN `paidAt` DATETIME(3) NULL,
  ADD COLUMN `paymentMethod` VARCHAR(191) NULL,
  ADD COLUMN `paymentRef` VARCHAR(191) NULL;

CREATE TABLE IF NOT EXISTS `invoice_items` (
  `id` VARCHAR(191) NOT NULL,
  `invoiceId` VARCHAR(191) NOT NULL,
  `employeeId` VARCHAR(191) NULL,
  `description` VARCHAR(191) NOT NULL,
  `hours` DOUBLE NOT NULL DEFAULT 0,
  `rate` DOUBLE NOT NULL DEFAULT 0,
  `amount` DOUBLE NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `invoice_items_invoiceId_fkey`(`invoiceId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `invoice_items` ADD CONSTRAINT `invoice_items_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `project_time_logs` ADD COLUMN `invoiceId` VARCHAR(191) NULL;
CREATE INDEX `project_time_logs_invoiceId_fkey` ON `project_time_logs`(`invoiceId`);
ALTER TABLE `project_time_logs` ADD CONSTRAINT `project_time_logs_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `invoices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
