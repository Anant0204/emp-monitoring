-- Task "Mark Done": the employee confirms the work is finished while the task is in Quality Assurance.
-- completedAt is empty until then, and is cleared again if the task goes back to In Operations.
-- Only needed if you do not run `npx prisma db push`.

ALTER TABLE `tasks` ADD COLUMN `completedAt` DATETIME(3) NULL;
ALTER TABLE `tasks` ADD COLUMN `completedById` VARCHAR(191) NULL;
