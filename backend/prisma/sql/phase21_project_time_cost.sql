-- The hourly cost of a person, saved when their project time is approved (labour cost and budget used).
-- Run phase19_project_time_approval_invoice.sql first. Only needed if you do not run `npx prisma db push`.

ALTER TABLE `project_time_entries` ADD COLUMN `costRate` DOUBLE NULL;
