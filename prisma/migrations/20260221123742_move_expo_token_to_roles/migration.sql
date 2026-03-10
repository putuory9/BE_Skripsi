/*
  Warnings:

  - You are about to drop the column `expo_token` on the `user` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `admin` ADD COLUMN `expo_token` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `pelanggan` ADD COLUMN `expo_token` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `pemborong` ADD COLUMN `expo_token` VARCHAR(255) NULL;

-- AlterTable
ALTER TABLE `user` DROP COLUMN `expo_token`;
