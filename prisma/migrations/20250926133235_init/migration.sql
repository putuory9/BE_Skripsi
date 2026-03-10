-- CreateTable
CREATE TABLE `pengguna` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `role` ENUM('ADMIN', 'PELANGGAN', 'PEMBORONG') NOT NULL,
    `nama` VARCHAR(200) NOT NULL,
    `email` VARCHAR(200) NOT NULL,
    `no_hp` VARCHAR(30) NULL,
    `password` VARCHAR(255) NOT NULL,
    `nama_usaha` VARCHAR(150) NULL,
    `alamat` VARCHAR(200) NULL,
    `gambar` VARCHAR(200) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pengguna_email_key`(`email`),
    UNIQUE INDEX `pengguna_no_hp_key`(`no_hp`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `layanan` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `nama` VARCHAR(150) NOT NULL,
    `gambar` VARCHAR(200) NULL,
    `kategori` ENUM('Paras', 'Candi') NULL,
    `satuan` VARCHAR(50) NOT NULL DEFAULT 'm2',
    `harga_dasar` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `aktif` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pesanan` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_pelanggan` INTEGER UNSIGNED NOT NULL,
    `id_pemborong` INTEGER UNSIGNED NOT NULL,
    `id_layanan` INTEGER UNSIGNED NOT NULL,
    `status` ENUM('MENUNGGU', 'MENUNGGU_BAYAR', 'SUDAH_BAYAR', 'DIJADWALKAN', 'PROSES', 'SELESAI', 'BATAL') NOT NULL DEFAULT 'MENUNGGU',
    `alamat` TEXT NOT NULL,
    `catatan` TEXT NULL,
    `total` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pesanan_id_pelanggan_idx`(`id_pelanggan`),
    INDEX `pesanan_id_pemborong_idx`(`id_pemborong`),
    INDEX `pesanan_id_layanan_idx`(`id_layanan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pembayaran` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_pesanan` INTEGER UNSIGNED NOT NULL,
    `metode` VARCHAR(100) NULL,
    `jumlah` DECIMAL(12, 2) NOT NULL,
    `status` ENUM('DIBUAT', 'MENUNGGU', 'BERHASIL', 'GAGAL', 'DIKEMBALIKAN') NOT NULL DEFAULT 'DIBUAT',
    `id_transaksi` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pembayaran_id_pesanan_idx`(`id_pesanan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `galery` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `gambar` VARCHAR(200) NULL,
    `deskripsi` VARCHAR(200) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifikasi` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `judul` VARCHAR(200) NOT NULL,
    `isi` VARCHAR(200) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `id_pengguna` INTEGER UNSIGNED NOT NULL,

    INDEX `notifikasi_id_pengguna_idx`(`id_pengguna`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_id_pelanggan_fkey` FOREIGN KEY (`id_pelanggan`) REFERENCES `pengguna`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_id_pemborong_fkey` FOREIGN KEY (`id_pemborong`) REFERENCES `pengguna`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pesanan` ADD CONSTRAINT `pesanan_id_layanan_fkey` FOREIGN KEY (`id_layanan`) REFERENCES `layanan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pembayaran` ADD CONSTRAINT `pembayaran_id_pesanan_fkey` FOREIGN KEY (`id_pesanan`) REFERENCES `pesanan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifikasi` ADD CONSTRAINT `notifikasi_id_pengguna_fkey` FOREIGN KEY (`id_pengguna`) REFERENCES `pengguna`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
