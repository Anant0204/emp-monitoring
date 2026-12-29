-- The bill rate of a project is now PER HOUR. The rates saved before this change were per day.
-- This turns every saved day rate into an hour rate (8 hours = 1 day): 12000 / day becomes 1500 / hour.
--
-- Needed also when you use `npx prisma db push`: that command does not change saved rates.
-- Make a database backup, then run this file ONE time, together with the new code.
-- A second run stops at CREATE TABLE ("already exists"), before any rate is changed.
-- Do not use an option that continues after an error (such as mysql --force).
--
-- If a project already has an hourly rate, leave it out: add this to the end of the SELECT below,
--   AND `id` NOT IN ('project-id')

-- The old rates are kept here, so the change can be undone
CREATE TABLE `project_day_rate_backup` AS
  SELECT `id`, `name`, `billableRate` AS `dayRate` FROM `projects` WHERE `billableRate` > 0;

UPDATE `projects` p
  JOIN `project_day_rate_backup` b ON b.`id` = p.`id`
  SET p.`billableRate` = ROUND(b.`dayRate` / 8, 2);

-- Check the result:
--   SELECT p.name, b.dayRate, p.billableRate AS hourRate FROM projects p JOIN project_day_rate_backup b ON b.id = p.id;
-- Undo:
--   UPDATE projects p JOIN project_day_rate_backup b ON b.id = p.id SET p.billableRate = b.dayRate;
-- When the rates are checked, remove the copy (prisma db push warns about it while it exists):
--   DROP TABLE project_day_rate_backup;
