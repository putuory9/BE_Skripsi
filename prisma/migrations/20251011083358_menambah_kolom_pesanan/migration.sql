/*
  Warnings:

  - A unique constraint covering the columns `[orderId]` on the table `pesanan` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `orderId` to the `pesanan` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `pesanan` ADD COLUMN `orderId` VARCHAR(191) NOT NULL,
    ADD COLUMN `paymentType` VARCHAR(191) NULL,
    ADD COLUMN `redirectUrl` VARCHAR(191) NULL,
    ADD COLUMN `snapToken` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `pesanan_orderId_key` ON `pesanan`(`orderId`);
