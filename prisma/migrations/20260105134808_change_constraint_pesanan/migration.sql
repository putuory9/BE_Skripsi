-- DropForeignKey
ALTER TABLE `pesanan` DROP FOREIGN KEY `pesanan_id_pelanggan_fkey`;

-- DropForeignKey
ALTER TABLE `pesanan` DROP FOREIGN KEY `pesanan_id_pemborong_fkey`;

-- AlterTable
ALTER TABLE `pesanan` ADD COLUMN `pelangganId` INTEGER UNSIGNED NULL,
    ADD COLUMN `pemborongId` INTEGER UNSIGNED NULL;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_id_pelanggan_fkey` FOREIGN KEY (`id_pelanggan`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_id_pemborong_fkey` FOREIGN KEY (`id_pemborong`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_pemborongId_fkey` FOREIGN KEY (`pemborongId`) REFERENCES `pemborong`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_pelangganId_fkey` FOREIGN KEY (`pelangganId`) REFERENCES `pelanggan`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
