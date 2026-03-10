import { PrismaClient } from "@prisma/client";
import { put, del } from "@vercel/blob";

const prisma = new PrismaClient();

const KATEGORI_ENUM = [
  "Candi",
  "Pelinggih",
  "Gapura",
  "Tempelan_Rumah",
  "Tempelan_Villa",
];

const normalizeEnumCandidate = (s) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "_"); // "tempelan villa" / "tempelan_villa" -> "tempelan_villa"

const mapToKategoriEnum = (input) => {
  const key = normalizeEnumCandidate(input);
  const found = KATEGORI_ENUM.find((e) => normalizeEnumCandidate(e) === key);
  return found || null;
};

const normalizeHarga = (v) => {
  // Decimal Prisma aman menerima string angka
  const s = String(v ?? "");
  const digitsOnly = s.replace(/[^\d]/g, "");
  return digitsOnly; // "" kalau invalid
};

export const getLayanan = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const kategoriEnum = mapToKategoriEnum(search);

    const where = search
      ? {
          OR: [
            { nama: { contains: search } },
            ...(kategoriEnum ? [{ kategori: { equals: kategoriEnum } }] : []),
          ],
        }
      : undefined;

    const layanan = await prisma.layanan.findMany({
      where,
      orderBy: { id: "desc" },
    });

    return res.json({ status: "Berhasil", data: layanan });
  } catch (error) {
    console.error("getLayanan error:", error);
    return res.status(500).json({ status: "error", message: error.message });
  }
};

export const getSatuLayanan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "ID tidak valid" });
    }

    const layanan = await prisma.layanan.findUnique({ where: { id } });
    if (!layanan) {
      return res.json({ status: "error", message: "Layanan tidak ditemukan" });
    }

    return res.json({ status: "Berhasil", data: layanan });
  } catch (error) {
    console.error("getSatuLayanan error:", error);
    return res
      .status(500)
      .json({ status: "error", message: "Terjadi kesalahan tidak terduga" });
  }
};

export const createLayanan = async (req, res) => {
  try {
    const { nama, kategori, satuan, harga_dasar } = req.body;
    const gambar = req.file;

    if (!nama)
      return res.json({ status: "error", message: "Nama wajib diisi" });
    if (!gambar)
      return res.json({ status: "error", message: "Gambar wajib diisi" });
    if (!kategori)
      return res.json({ status: "error", message: "Kategori wajib diisi" });
    if (!satuan)
      return res.json({ status: "error", message: "Satuan wajib diisi" });
    if (!harga_dasar)
      return res.json({ status: "error", message: "Harga wajib diisi" });

    // ✅ kategori harus enum
    const kategoriEnum = mapToKategoriEnum(kategori);
    if (!kategoriEnum) {
      return res.status(400).json({
        status: "error",
        message: `Kategori tidak valid. Pilih: ${KATEGORI_ENUM.join(", ")}`,
      });
    }

    // ✅ harga bersih (hindari NaN / format 250.000)
    const hargaClean = normalizeHarga(harga_dasar);
    if (!hargaClean) {
      return res
        .status(400)
        .json({ status: "error", message: "Harga wajib angka" });
    }

    const safe = gambar.originalname.replace(/[^\w.\-]+/g, "_");
    const key = `upload/${Date.now()}-${safe}`;

    const { url } = await put(key, gambar.buffer, {
      access: "public",
      contentType: gambar.mimetype,
    });

    const newLayanan = await prisma.layanan.create({
      data: {
        nama,
        gambar: url,
        kategori: kategoriEnum,
        satuan,
        harga_dasar: hargaClean, // Decimal Prisma OK dengan string angka
      },
    });

    return res.json({ status: "Berhasil", data: newLayanan });
  } catch (error) {
    console.error("createLayanan error:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

export const updateLayanan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "ID tidak valid" });
    }

    const { nama, kategori, satuan, harga_dasar } = req.body;
    const gambar = req.file;

    const layanan = await prisma.layanan.findUnique({ where: { id } });
    if (!layanan) {
      return res.json({ status: "error", message: "Layanan tidak ditemukan" });
    }

    if (!nama)
      return res.json({ status: "error", message: "Nama wajib diisi" });
    if (!kategori)
      return res.json({ status: "error", message: "Kategori wajib diisi" });
    if (!satuan)
      return res.json({ status: "error", message: "Satuan wajib diisi" });
    if (!harga_dasar)
      return res.json({ status: "error", message: "Harga wajib diisi" });

    // ✅ kategori harus enum
    const kategoriEnum = mapToKategoriEnum(kategori);
    if (!kategoriEnum) {
      return res.status(400).json({
        status: "error",
        message: `Kategori tidak valid. Pilih: ${KATEGORI_ENUM.join(", ")}`,
      });
    }

    // ✅ harga bersih
    const hargaClean = normalizeHarga(harga_dasar);
    if (!hargaClean) {
      return res
        .status(400)
        .json({ status: "error", message: "Harga wajib angka" });
    }

    // ✅ default: pakai gambar lama
    let url = layanan.gambar ?? null;

    // ✅ kalau ada gambar baru, upload
    if (gambar) {
      const safe = gambar.originalname.replace(/[^\w.\-]+/g, "_");
      const key = `upload/${Date.now()}-${safe}`;

      const uploaded = await put(key, gambar.buffer, {
        access: "public",
        contentType: gambar.mimetype,
      });

      url = uploaded.url;

      // hapus gambar lama jika ada & berbeda
      if (
        layanan.gambar &&
        /^https?:\/\//i.test(layanan.gambar) &&
        layanan.gambar !== url
      ) {
        try {
          await del(layanan.gambar);
        } catch (err) {
          console.log("Gagal hapus gambar lama", err);
        }
      }
    }

    const updated = await prisma.layanan.update({
      where: { id },
      data: {
        nama,
        gambar: url,
        kategori: kategoriEnum,
        satuan,
        harga_dasar: hargaClean,
      },
    });

    return res.json({
      status: "Berhasil",
      message: "Layanan berhasil diupdate",
      data: updated,
    });
  } catch (error) {
    console.error("updateLayanan error:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

export const deleteLayanan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "ID tidak valid" });
    }

    const layanan = await prisma.layanan.findUnique({ where: { id } });
    if (!layanan) {
      return res.json({ status: "error", message: "Layanan tidak ditemukan" });
    }

    await prisma.layanan.delete({ where: { id } });

    if (layanan.gambar && /^https?:\/\//i.test(layanan.gambar)) {
      try {
        await del(layanan.gambar);
      } catch (error) {
        console.log("Gagal hapus gambar", error);
      }
    }

    return res.json({
      status: "Berhasil",
      message: "Berhasil menghapus layanan",
    });
  } catch (error) {
    console.error("deleteLayanan error:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};
