-- AlterTable
ALTER TABLE `user` ADD COLUMN `resetOtp` VARCHAR(191) NULL,
    ADD COLUMN `resetOtpExpiredAt` DATETIME(3) NULL;
