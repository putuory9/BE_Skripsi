/*
  Warnings:

  - You are about to drop the `notifikasi` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `notifikasi` DROP FOREIGN KEY `notifikasi_id_pengguna_fkey`;

-- DropTable
DROP TABLE `notifikasi`;
