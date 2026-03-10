import { PrismaClient } from "@prisma/client";
import { put, del } from "@vercel/blob";

const prisma = new PrismaClient();

export const getGalery = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();

    const galery = await prisma.galery.findMany({
      where: search
        ? {
            deskripsi: {
              contains: search,
              // mode: "insensitive", // ❌ hapus (MySQL tidak support)
            },
          }
        : undefined,
      orderBy: { id: "desc" },
    });

    return res.status(200).json({ status: "Berhasil", data: galery });
  } catch (error) {
    console.error("getGalery error:", error);
    return res.status(500).json({
      status: "error",
      message: error?.message || "Terjadi kesalahan tidak terduga",
    });
  }
};

export const createGalery = async (req, res) => {
  try {
    const { deskripsi } = req.body;
    const gambar = req.file;
    if (!deskripsi)
      return res.json({ status: "error", message: "deskripsi wajib diisi" });

    const safe = gambar.originalname.replace(/[^\w.\-]+/g, "_");
    const key = `upload/galery/${Date.now()}-${safe}`;

    const { url } = await put(key, gambar.buffer, {
      access: "public",
      contentType: gambar.mimetype,
    });
    const galery = await prisma.galery.create({
      data: { deskripsi, gambar: url },
    });
    return res.json({ status: "Berhasil", data: galery });
  } catch (error) {
    res.json({
      status: "error",
      message: "Terjasi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

export const updateGalery = async (req, res) => {
  try {
    const { deskripsi } = req.body;
    const gambar = req.file;
    const id = Number(req.params.id);

    if (!deskripsi || String(deskripsi).trim() === "") {
      return res.json({ status: "error", message: "deskripsi wajib diisi" });
    }

    if (!gambar) {
      return res.json({ status: "error", message: "gambar wajib diupload" });
    }

    const galery = await prisma.galery.findUnique({ where: { id } });
    if (!galery) {
      return res.json({
        status: "error",
        message: "data galery tidak ditemukan",
      });
    }

    const safe = gambar.originalname.replace(/[^\w.\-]+/g, "_");
    const key = `upload/${Date.now()}-${safe}`;

    const { url } = await put(key, gambar.buffer, {
      access: "public",
      contentType: gambar.mimetype,
    });

    const updated = await prisma.galery.update({
      where: { id },
      data: { deskripsi: String(deskripsi).trim(), gambar: url },
    });

    // hapus gambar lama
    if (
      galery.gambar &&
      /^https?:\/\//i.test(galery.gambar) &&
      galery.gambar !== url
    ) {
      try {
        await del(galery.gambar);
      } catch (error) {
        console.log("Gagal hapus gambar", error);
      }
    }

    return res.json({ status: "Berhasil", data: updated });
  } catch (error) {
    return res.json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

export const deleteGalery = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const galery = await prisma.galery.findUnique({
      where: { id },
    });
    if (!galery)
      return res.json({ status: "error", message: "galery Tidak ditemukan" });
    await prisma.galery.delete({ where: { id } });
    if (galery.gambar) {
      try {
        await del(galery.gambar);
      } catch (error) {
        console.log("Gagal hapus gambar", error);
      }
    }
    return res.json({
      status: "Berhasil",
      message: "Berhasil menghapus galery",
    });
  } catch (error) {
    res.json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};
