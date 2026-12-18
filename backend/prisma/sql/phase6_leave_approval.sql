-- Phase 6: leave approval. Not needed if you ran `npx prisma db push`.
-- Existing leave rows stay valid: they become APPROVED (the default).
ALTER TABLE `time_offs`
  ADD COLUMN `status` VARCHAR(191) NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN `reviewedById` VARCHAR(191) NULL,
  ADD COLUMN `reviewedByName` VARCHAR(191) NULL,
  ADD COLUMN `reviewedAt` DATETIME(3) NULL,
  ADD COLUMN `reviewNote` TEXT NULL;
