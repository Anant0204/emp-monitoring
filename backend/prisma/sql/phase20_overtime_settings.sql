-- Overtime and day-length settings of the organization (Payroll rules screen).
-- Existing organizations keep today's behaviour: overtime on, 1.5x, full day 8 hours, half day 4 hours.
-- Only needed if you do not run `npx prisma db push`.

ALTER TABLE `payroll_settings` ADD COLUMN `overtimeEnabled` BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE `payroll_settings` ADD COLUMN `overtimeMultiplier` DOUBLE NOT NULL DEFAULT 1.5;
ALTER TABLE `payroll_settings` ADD COLUMN `fullDayMinutes` INTEGER NOT NULL DEFAULT 480;
ALTER TABLE `payroll_settings` ADD COLUMN `halfDayMinutes` INTEGER NOT NULL DEFAULT 240;
