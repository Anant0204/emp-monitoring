-- Daily pay rate for employees (MySQL). Run ONCE, then run: npx prisma generate
-- Not needed if you already ran "npx prisma db push". It only adds one column.

ALTER TABLE `employees`
    ADD COLUMN `dailyRate` DOUBLE NOT NULL DEFAULT 0;
