/*
  Warnings:

  - You are about to alter the column `status` on the `pembayaran` table. The data in that column could be lost. The data in that column will be cast from `Enum(EnumId(2))` to `Enum(EnumId(3))`.
  - You are about to drop the column `orderId` on the `pesanan` table. All the data in the column will be lost.
  - You are about to drop the column `paymentType` on the `pesanan` table. All the data in the column will be lost.
  - You are about to drop the column `redirectUrl` on the `pesanan` table. All the data in the column will be lost.
  - You are about to drop the column `snapToken` on the `pesanan` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[orderId]` on the table `pembayaran` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `orderId` to the `pembayaran` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX `pesanan_orderId_key` ON `pesanan`;

-- AlterTable
ALTER TABLE `pembayaran` ADD COLUMN `currency` VARCHAR(191) NOT NULL DEFAULT 'IDR',
    ADD COLUMN `froudStatus` VARCHAR(191) NULL,
    ADD COLUMN `orderId` VARCHAR(191) NOT NULL,
    ADD COLUMN `paymentType` VARCHAR(191) NULL,
    ADD COLUMN `redirectUrl` VARCHAR(191) NULL,
    ADD COLUMN `snapToken` VARCHAR(191) NULL,
    MODIFY `status` ENUM('PENDING', 'PAID', 'CHALLENGE', 'FAILED', 'EXPIRED', 'CANCELED', 'REFUND') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `pesanan` DROP COLUMN `orderId`,
    DROP COLUMN `paymentType`,
    DROP COLUMN `redirectUrl`,
    DROP COLUMN `snapToken`;

-- CreateIndex
CREATE UNIQUE INDEX `pembayaran_orderId_key` ON `pembayaran`(`orderId`);
