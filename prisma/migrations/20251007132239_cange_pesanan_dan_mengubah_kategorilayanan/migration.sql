/*
  Warnings:

  - The values [Paras] on the enum `layanan_kategori` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterTable
ALTER TABLE `layanan` MODIFY `kategori` ENUM('Candi', 'Pelinggih', 'Gapura', 'Tempelan_Rumah', 'Tempelan_Villa') NULL;
