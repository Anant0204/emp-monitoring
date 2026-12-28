-- Employee gender (FEMALE / MALE / OTHER). Optional: old employees stay empty until the admin sets it.
-- Maternity leave is only for FEMALE and Paternity leave only for MALE employees.
-- Only needed if you do not run `npx prisma db push`.

ALTER TABLE `employees` ADD COLUMN `gender` ENUM('FEMALE', 'MALE', 'OTHER') NULL;
