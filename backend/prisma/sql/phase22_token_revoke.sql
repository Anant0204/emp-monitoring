-- Login tokens that can be taken back.
--   users.tokensValidAfter : after a password change, every token made before this moment stops working (all devices).
--   revoked_tokens         : a logout stops only the token of that device; the other devices stay logged in.
-- Only needed if you do not run `npx prisma db push`. Until it is run, the app works as before (tokens are not taken back).

ALTER TABLE `users` ADD COLUMN `tokensValidAfter` DATETIME(3) NULL;

CREATE TABLE IF NOT EXISTS `revoked_tokens` (
    `jti` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `revoked_tokens_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`jti`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
