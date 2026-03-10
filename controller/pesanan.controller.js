import { PrismaClient } from "@prisma/client";
import { put } from "@vercel/blob";
import { sendPush } from "./push.controller.js";

const prisma = new PrismaClient();

/**
 * GET /api/v1/pesanan
 */
export const getPesanan = async (req, res) => {
  try {
    const pesanan = await prisma.pesanan.findMany({
      orderBy: { created_at: "desc" },
      select: {
        // ===== fields utama pesanan (ambil semua yang kamu butuh) =====
        id: true,
        id_pelanggan: true, // ini userId pelanggan (sesuai desain kamu)
        id_pemborong: true, // ini userId pemborong (sesuai desain kamu)
        id_layanan: true,
        alamat: true,
        catatan: true,
        total: true,
        status: true,
        bukti_selesai: true,
        bukti_selesai_at: true,
        created_at: true,
        updated_at: true,

        // ===== relasi user pelanggan (Pesanan.id_pelanggan -> User.id) =====
        pelanggan: {
          select: {
            id: true, // userId pelanggan
            id_pelanggan: true, // pelangganId (role table)
            pelanggan: {
              select: {
                id: true,
                nama: true,
              },
            },
          },
        },

        // ===== relasi user pemborong (Pesanan.id_pemborong -> User.id) =====
        pemborong: {
          select: {
            id: true, // userId pemborong
            id_pemborong: true, // pemborongId (role table)
            pemborong: {
              select: {
                id: true,
                nama: true,
              },
            },
          },
        },

        // optional
        layanan: true,
        pembayaran: true,
      },
    });

    // ✅ rapikan response biar frontend gampang (tambahkan nama_pelanggan & nama_pemborong)
    const mapped = pesanan.map((p) => ({
      ...p,

      // userId sudah ada di p.id_pelanggan / p.id_pemborong
      // tapi kalau kamu mau sekalian kirim id role:
      pelangganId: p?.pelanggan?.id_pelanggan ?? null,
      pemborongId: p?.pemborong?.id_pemborong ?? null,

      nama_pelanggan: p?.pelanggan?.pelanggan?.nama ?? null,
      nama_pemborong: p?.pemborong?.pemborong?.nama ?? null,

      // opsional: buang nested besar kalau nggak mau
      // pelanggan: p.pelanggan,
      // pemborong: p.pemborong,
    }));

    return res.json({ status: "Berhasil", data: mapped });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

/**
 * POST /api/v1/pesanan
 * body:
 * - id_pelanggan (required)
 * - id_pemborong (required)
 * - id_layanan (required)
 * - alamat (optional / boleh null / kosong)
 * - catatan (optional / boleh null / kosong)
 * - total (required)
 */
export const createPesanan = async (req, res) => {
  try {
    const id_pelanggan = Number(req.body.id_pelanggan);
    const id_pemborong = Number(req.body.id_pemborong);
    const id_layanan = Number(req.body.id_layanan);

    const alamat =
      req.body.alamat === undefined || req.body.alamat === null
        ? null
        : String(req.body.alamat).trim();

    const catatan =
      req.body.catatan === undefined || req.body.catatan === null
        ? null
        : String(req.body.catatan).trim();

    const totalRaw = req.body.total;
    const total = totalRaw === undefined || totalRaw === null ? null : totalRaw;

    if (!id_pelanggan || id_pelanggan <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "id_pelanggan wajib diisi" });

    if (!id_pemborong || id_pemborong <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "id_pemborong wajib diisi" });

    if (!id_layanan || id_layanan <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "id_layanan wajib diisi" });

    if (total === null || total === "" || Number(total) <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "total wajib diisi" });

    // ✅ buat pesanan
    const pesanan = await prisma.pesanan.create({
      data: {
        id_pelanggan,
        id_pemborong,
        id_layanan,
        alamat: alamat && alamat.length > 0 ? alamat : null,
        catatan: catatan && catatan.length > 0 ? catatan : null,
        total: Number(total),
      },
    });

    console.log("[CREATE_PESANAN] pesanan dibuat:", {
      pesananId: pesanan.id,
      id_pelanggan,
      id_pemborong,
      id_layanan,
      total: Number(total),
    });

    // ==========================
    // ✅ PUSH NOTIF KE PEMBORONG + SIMPAN KE TABEL NOTIFIKASI
    // alur: id_pemborong (request) -> user -> pemborong -> expo_token
    // ==========================
    let pushResult = "skip";
    let notifSaved = null;

    const notifMessage = `Ada pesanan baru #${pesanan.id}. Silakan cek aplikasi.`;

    try {
      // 1) cari user pemborong (anggap id_pemborong dari request adalah userId)
      const userPemborong = await prisma.user.findUnique({
        where: { id: id_pemborong },
        select: { id: true, id_pemborong: true },
      });

      console.log("[CREATE_PESANAN] userPemborong =", userPemborong);

      if (!userPemborong) {
        pushResult = "user pemborong tidak ditemukan";
      } else if (!userPemborong.id_pemborong) {
        pushResult =
          "user pemborong tidak terhubung ke tabel pemborong (id_pemborong kosong)";
      } else {
        // 2) cari pemborong dan tokennya
        const pemborong = await prisma.pemborong.findUnique({
          where: { id: userPemborong.id_pemborong },
          select: { id: true, expo_token: true },
        });

        const tokenMasked = pemborong?.expo_token
          ? `${pemborong.expo_token.slice(0, 10)}...${pemborong.expo_token.slice(
              -6,
            )}`
          : null;

        console.log("[CREATE_PESANAN] pemborong =", {
          pemborongId: pemborong?.id ?? null,
          tokenFound: Boolean(pemborong?.expo_token),
          tokenMasked,
        });

        // ✅ Jika ada token, kirim push
        if (pemborong?.expo_token) {
          const tickets = await sendPush({
            token: pemborong.expo_token,
            title: "Pesanan Baru",
            body: notifMessage,
            metadata: {
              pesananId: pesanan.id,
              status: pesanan.status ?? "BARU",
              type: "PESANAN_BARU",
            },
          });

          pushResult = tickets;
          console.log("[CREATE_PESANAN] push sent tickets =", tickets);

          // ✅ SIMPAN NOTIFIKASI KE DB (userId = user pemborong)
          notifSaved = await prisma.notifikasi.create({
            data: {
              userId: userPemborong.id, // <- userId penerima notifikasi
              message: notifMessage,
              isRead: false,
            },
          });

          console.log("[CREATE_PESANAN] notifikasi saved =", {
            notifId: notifSaved?.id,
            userId: notifSaved?.userId,
          });
        } else {
          pushResult = "expo_token pemborong tidak ditemukan";

          // (Opsional) tetap simpan notif walau token kosong
          // notifSaved = await prisma.notifikasi.create({
          //   data: { userId: userPemborong.id, message: notifMessage, isRead: false },
          // });
        }
      }
    } catch (e) {
      console.error("[CREATE_PESANAN] push/notif error:", e);
      pushResult = `push error: ${e.message}`;
    }

    return res.status(201).json({
      status: "Berhasil",
      data: pesanan,
      push: pushResult,
      notifikasi: notifSaved
        ? {
            id: notifSaved.id,
            userId: notifSaved.userId,
            isRead: notifSaved.isRead,
          }
        : null,
    });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

/**
 * PATCH /api/v1/pesanan/menunggu-bayar/:id
 */
export const statusMenungguBayar = async (req, res) => {
  try {
    const id = Number(req.params.id);
    console.log(
      "[MENUNGGU_BAYAR] pesananId raw:",
      req.params.id,
      "parsed:",
      id,
    );

    if (!id || id <= 0) {
      console.warn("[MENUNGGU_BAYAR] id tidak valid:", id);
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });
    }

    // 1) Ambil pesanan dulu untuk dapat id_pelanggan (yang kamu simpan di pesanan)
    const pesanan = await prisma.pesanan.findUnique({
      where: { id },
      select: { id: true, id_pelanggan: true },
    });

    console.log("[MENUNGGU_BAYAR] pesanan =", pesanan);

    if (!pesanan) {
      console.warn("[MENUNGGU_BAYAR] Pesanan tidak ditemukan. id =", id);
      return res
        .status(404)
        .json({ status: "error", message: "Pesanan tidak ditemukan" });
    }

    if (!pesanan.id_pelanggan) {
      console.warn(
        "[MENUNGGU_BAYAR] pesanan tidak punya id_pelanggan. pesananId =",
        id,
      );
      return res.status(400).json({
        status: "error",
        message: "Pesanan tidak memiliki id_pelanggan",
      });
    }

    // 2) Update status pesanan
    await prisma.pesanan.update({
      where: { id },
      data: { status: "MENUNGGU_BAYAR" },
    });

    console.log("[MENUNGGU_BAYAR] status diupdate. pesananId =", id);

    // 3) Cari user berdasarkan id yang ada di pesanan.id_pelanggan
    const user = await prisma.user.findUnique({
      where: { id: pesanan.id_pelanggan },
      select: { id: true, id_pelanggan: true },
    });

    console.log("[MENUNGGU_BAYAR] user =", user);

    if (!user) {
      console.warn(
        "[MENUNGGU_BAYAR] User tidak ditemukan. userId(pesanan.id_pelanggan) =",
        pesanan.id_pelanggan,
      );
      return res.status(404).json({
        status: "error",
        message: "User tidak ditemukan dari id_pelanggan di pesanan",
      });
    }

    if (!user.id_pelanggan) {
      console.warn(
        "[MENUNGGU_BAYAR] user tidak punya id_pelanggan. userId =",
        user.id,
      );
      return res.status(400).json({
        status: "error",
        message: "User tidak terhubung ke pelanggan (id_pelanggan kosong)",
      });
    }

    // 4) Ambil expo_token dari tabel pelanggan berdasarkan user.id_pelanggan
    const pelanggan = await prisma.pelanggan.findUnique({
      where: { id: user.id_pelanggan },
      select: { id: true, expo_token: true },
    });

    const tokenMasked = pelanggan?.expo_token
      ? `${pelanggan.expo_token.slice(0, 10)}...${pelanggan.expo_token.slice(-6)}`
      : null;

    console.log("[MENUNGGU_BAYAR] pelangganId =", pelanggan?.id ?? null);
    console.log("[MENUNGGU_BAYAR] expo_token masked =", tokenMasked);
    console.log(
      "[MENUNGGU_BAYAR] token ditemukan? =",
      Boolean(pelanggan?.expo_token),
    );

    // ==========================
    // ✅ SIMPAN NOTIFIKASI KE DB
    // ==========================
    const notifMessage = `Pesanan #${id} sekarang MENUNGGU_BAYAR. Silakan lakukan pembayaran.`;

    let notifDb = null;
    try {
      notifDb = await prisma.notifikasi.create({
        data: {
          userId: user.id, // ✅ userId yang menerima notifikasi (pelanggan)
          message: notifMessage, // ✅ isi notifikasi
          isRead: false, // ✅ belum dibaca
        },
        select: {
          id: true,
          userId: true,
          message: true,
          isRead: true,
          createdAt: true,
        },
      });

      console.log("[MENUNGGU_BAYAR] notif saved =", notifDb);
    } catch (e) {
      console.error("[MENUNGGU_BAYAR] notif db error:", e);
      // tidak menggagalkan proses utama, tapi kamu bisa ubah jadi return error kalau mau
    }

    // ==========================
    // ✅ PUSH NOTIF KE PELANGGAN
    // ==========================
    let tickets = null;

    if (pelanggan?.expo_token) {
      console.log(
        "[MENUNGGU_BAYAR] kirim push -> mulai. pelangganId =",
        pelanggan.id,
      );

      tickets = await sendPush({
        token: pelanggan.expo_token,
        title: "Status Pesanan",
        body: "Pesanan kamu sekarang MENUNGGU_BAYAR",
        metadata: { pesananId: id, status: "MENUNGGU_BAYAR" },
      });

      console.log("[MENUNGGU_BAYAR] kirim push -> selesai. tickets =", tickets);
    } else {
      console.warn("[MENUNGGU_BAYAR] token kosong -> push tidak dikirim");
    }

    return res.json({
      status: "Berhasil",
      message: "Status berhasil diubah",
      push: pelanggan?.expo_token ? tickets : "token tidak ditemukan",
      notif: notifDb ? "tersimpan" : "gagal simpan / skip",
      debug: {
        pesananId: id,
        id_pelanggan_di_pesanan: pesanan.id_pelanggan,
        userId: user.id,
        pelangganId: pelanggan?.id ?? null,
        tokenFound: Boolean(pelanggan?.expo_token),
        tokenMasked,
        notifId: notifDb?.id ?? null,
      },
    });
  } catch (error) {
    console.error("[MENUNGGU_BAYAR] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

/**
 * PATCH /api/v1/pesanan/sudah-bayar/:id
 */
export const statusSudahBayar = async (req, res) => {
  try {
    const id = Number(req.params.id);
    console.log("[SUDAH_BAYAR] pesananId raw:", req.params.id, "parsed:", id);

    if (!id || id <= 0) {
      console.warn("[SUDAH_BAYAR] id pesanan tidak valid:", id);
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });
    }

    // ✅ Ambil pesanan untuk dapat id_pemborong
    const pesanan = await prisma.pesanan.findUnique({
      where: { id },
      select: { id: true, id_pemborong: true },
    });

    console.log("[SUDAH_BAYAR] pesanan =", pesanan);

    if (!pesanan) {
      return res.status(404).json({
        status: "error",
        message: "Pesanan tidak ditemukan",
      });
    }

    if (!pesanan.id_pemborong) {
      return res.status(400).json({
        status: "error",
        message: "Pesanan tidak memiliki id_pemborong",
      });
    }

    // ✅ Update status pesanan
    await prisma.pesanan.update({
      where: { id },
      data: { status: "SUDAH_BAYAR" },
    });

    console.log(
      "[SUDAH_BAYAR] status diupdate -> SUDAH_BAYAR, pesananId =",
      id,
    );

    // ✅ 1) Query ke tabel user berdasarkan id pemborong yang ada di pesanan (dianggap userId)
    const userPemborong = await prisma.user.findUnique({
      where: { id: pesanan.id_pemborong },
      select: { id: true, id_pemborong: true },
    });

    console.log("[SUDAH_BAYAR] userPemborong =", userPemborong);

    if (!userPemborong) {
      return res.status(404).json({
        status: "error",
        message: "User pemborong tidak ditemukan dari id_pemborong di pesanan",
      });
    }

    if (!userPemborong.id_pemborong) {
      return res.status(400).json({
        status: "error",
        message:
          "User pemborong tidak terhubung ke tabel pemborong (id_pemborong kosong)",
      });
    }

    // ✅ 2) Query ke tabel pemborong berdasarkan id_pemborong di user, ambil expo_token
    const pemborong = await prisma.pemborong.findUnique({
      where: { id: userPemborong.id_pemborong },
      select: { id: true, expo_token: true },
    });

    const tokenMasked = pemborong?.expo_token
      ? `${pemborong.expo_token.slice(0, 10)}...${pemborong.expo_token.slice(-6)}`
      : null;

    console.log("[SUDAH_BAYAR] pemborongId =", pemborong?.id ?? null);
    console.log("[SUDAH_BAYAR] expo_token masked =", tokenMasked);
    console.log(
      "[SUDAH_BAYAR] token ditemukan? =",
      Boolean(pemborong?.expo_token),
    );

    // ==========================
    // ✅ SIMPAN NOTIFIKASI KE DB
    // ==========================
    const notifMessage = `Pembayaran pesanan #${id} sudah diterima (SUDAH_BAYAR).`;

    let notifDb = null;
    try {
      notifDb = await prisma.notifikasi.create({
        data: {
          userId: userPemborong.id, // ✅ user pemborong penerima notifikasi
          message: notifMessage,
          isRead: false,
        },
        select: {
          id: true,
          userId: true,
          message: true,
          isRead: true,
          createdAt: true,
        },
      });

      console.log("[SUDAH_BAYAR] notif saved =", notifDb);
    } catch (e) {
      console.error("[SUDAH_BAYAR] notif db error:", e);
      // optional: jangan gagalkan proses utama
    }

    // ✅ Kirim push kalau token ada
    let tickets = null;
    if (pemborong?.expo_token) {
      tickets = await sendPush({
        token: pemborong.expo_token,
        title: "Pembayaran Masuk",
        body: "Pembayaran pesanan sudah diterima (SUDAH_BAYAR).",
        metadata: { pesananId: id, status: "SUDAH_BAYAR" },
      });

      console.log("[SUDAH_BAYAR] push tickets =", tickets);
    } else {
      console.warn("[SUDAH_BAYAR] token kosong -> push tidak dikirim");
    }

    return res.json({
      status: "Berhasil",
      message: "Status berhasil diubah",
      push: pemborong?.expo_token ? tickets : "token tidak ditemukan",
      notif: notifDb ? "tersimpan" : "gagal simpan / skip",
      debug: {
        pesananId: id,
        id_pemborong_di_pesanan: pesanan.id_pemborong, // dianggap userId
        userId: userPemborong.id,
        pemborongId: pemborong?.id ?? null,
        tokenFound: Boolean(pemborong?.expo_token),
        tokenMasked,
        notifId: notifDb?.id ?? null,
      },
    });
  } catch (error) {
    console.error("[SUDAH_BAYAR] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

/**
 * PATCH /api/v1/pesanan/dijadwalkan/:id
 */
export const statusDijadwalkan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });

    await prisma.pesanan.update({
      where: { id },
      data: { status: "DIJADWALKAN" },
    });

    return res.json({ status: "Berhasil", message: "Status berhasil diubah" });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

/**
 * PATCH /api/v1/pesanan/proses/:id
 */
export const statusProses = async (req, res) => {
  try {
    const id = Number(req.params.id);
    console.log("[PROSES] pesananId raw:", req.params.id, "parsed:", id);

    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });
    }

    // 1) Ambil pesanan untuk dapat id_pelanggan (dianggap userId)
    const pesanan = await prisma.pesanan.findUnique({
      where: { id },
      select: { id: true, id_pelanggan: true },
    });

    console.log("[PROSES] pesanan =", pesanan);

    if (!pesanan) {
      return res.status(404).json({
        status: "error",
        message: "Pesanan tidak ditemukan",
      });
    }

    if (!pesanan.id_pelanggan) {
      return res.status(400).json({
        status: "error",
        message: "Pesanan tidak memiliki id_pelanggan",
      });
    }

    // 2) Update status
    await prisma.pesanan.update({
      where: { id },
      data: { status: "PROSES" },
    });

    console.log("[PROSES] status diupdate -> PROSES, pesananId =", id);

    // 3) Ambil user berdasarkan id_pelanggan di pesanan (dianggap userId)
    const userPelanggan = await prisma.user.findUnique({
      where: { id: pesanan.id_pelanggan },
      select: { id: true, id_pelanggan: true },
    });

    console.log("[PROSES] userPelanggan =", userPelanggan);

    if (!userPelanggan) {
      return res.status(404).json({
        status: "error",
        message: "User pelanggan tidak ditemukan dari id_pelanggan di pesanan",
      });
    }

    if (!userPelanggan.id_pelanggan) {
      return res.status(400).json({
        status: "error",
        message:
          "User tidak terhubung ke tabel pelanggan (id_pelanggan kosong)",
      });
    }

    // 4) Ambil expo_token dari tabel pelanggan berdasarkan id_pelanggan di user
    const pelanggan = await prisma.pelanggan.findUnique({
      where: { id: userPelanggan.id_pelanggan },
      select: { id: true, expo_token: true },
    });

    const tokenMasked = pelanggan?.expo_token
      ? `${pelanggan.expo_token.slice(0, 10)}...${pelanggan.expo_token.slice(-6)}`
      : null;

    console.log("[PROSES] pelangganId =", pelanggan?.id ?? null);
    console.log("[PROSES] token ditemukan? =", Boolean(pelanggan?.expo_token));
    console.log("[PROSES] token masked =", tokenMasked);

    // ==========================
    // ✅ SIMPAN NOTIFIKASI KE DB
    // ==========================
    const notifMessage = `Pesanan #${id} sedang diproses (PROSES).`;

    let notifDb = null;
    try {
      notifDb = await prisma.notifikasi.create({
        data: {
          userId: userPelanggan.id, // ✅ user pelanggan penerima notifikasi
          message: notifMessage,
          isRead: false,
        },
        select: {
          id: true,
          userId: true,
          message: true,
          isRead: true,
          createdAt: true,
        },
      });

      console.log("[PROSES] notif saved =", notifDb);
    } catch (e) {
      console.error("[PROSES] notif db error:", e);
      // optional: jangan gagalkan proses utama
    }

    let tickets = null;

    // 5) Kirim push kalau token ada
    if (pelanggan?.expo_token) {
      tickets = await sendPush({
        token: pelanggan.expo_token,
        title: "Pesanan Diproses",
        body: "Pesanan kamu sedang diproses (PROSES).",
        metadata: { pesananId: id, status: "PROSES" },
      });

      console.log("[PROSES] push tickets =", tickets);
    } else {
      console.warn("[PROSES] token kosong -> push tidak dikirim");
    }

    return res.json({
      status: "Berhasil",
      message: "Status berhasil diubah",
      push: pelanggan?.expo_token ? tickets : "token pelanggan tidak ditemukan",
      notif: notifDb ? "tersimpan" : "gagal simpan / skip",
      debug: {
        pesananId: id,
        id_pelanggan_di_pesanan: pesanan.id_pelanggan, // dianggap userId
        userId: userPelanggan.id,
        pelangganId: pelanggan?.id ?? null,
        tokenFound: Boolean(pelanggan?.expo_token),
        tokenMasked,
        notifId: notifDb?.id ?? null,
      },
    });
  } catch (error) {
    console.error("[PROSES] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};
/**
 * PATCH /api/v1/pesanan/selesai/:id
 */
export const statusSelesai = async (req, res) => {
  try {
    const id = Number(req.params.id);
    console.log("[SELESAI] pesananId raw:", req.params.id, "parsed:", id);

    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });
    }

    // 1️⃣ Ambil pesanan untuk dapat id_pemborong (dianggap userId)
    const pesanan = await prisma.pesanan.findUnique({
      where: { id },
      select: { id: true, id_pemborong: true },
    });

    console.log("[SELESAI] pesanan =", pesanan);

    if (!pesanan) {
      return res.status(404).json({
        status: "error",
        message: "Pesanan tidak ditemukan",
      });
    }

    if (!pesanan.id_pemborong) {
      return res.status(400).json({
        status: "error",
        message: "Pesanan tidak memiliki id_pemborong",
      });
    }

    // 2️⃣ Update status pesanan
    await prisma.pesanan.update({
      where: { id },
      data: { status: "SELESAI" },
    });

    console.log("[SELESAI] status diupdate -> SELESAI, pesananId =", id);

    // 3️⃣ Query user berdasarkan id_pemborong di pesanan (dianggap userId)
    const userPemborong = await prisma.user.findUnique({
      where: { id: pesanan.id_pemborong },
      select: { id: true, id_pemborong: true },
    });

    console.log("[SELESAI] userPemborong =", userPemborong);

    if (!userPemborong) {
      return res.status(404).json({
        status: "error",
        message: "User pemborong tidak ditemukan dari id_pemborong di pesanan",
      });
    }

    if (!userPemborong.id_pemborong) {
      return res.status(400).json({
        status: "error",
        message:
          "User tidak terhubung ke tabel pemborong (id_pemborong kosong)",
      });
    }

    // 4️⃣ Query pemborong untuk ambil expo_token
    const pemborong = await prisma.pemborong.findUnique({
      where: { id: userPemborong.id_pemborong },
      select: { id: true, expo_token: true },
    });

    const tokenMasked = pemborong?.expo_token
      ? `${pemborong.expo_token.slice(0, 10)}...${pemborong.expo_token.slice(-6)}`
      : null;

    console.log("[SELESAI] pemborongId =", pemborong?.id ?? null);
    console.log("[SELESAI] token ditemukan? =", Boolean(pemborong?.expo_token));
    console.log("[SELESAI] token masked =", tokenMasked);

    // ==========================
    // ✅ SIMPAN NOTIFIKASI KE DB
    // ==========================
    const notifMessage = `Pesanan #${id} sudah selesai (SELESAI).`;

    let notifDb = null;
    try {
      notifDb = await prisma.notifikasi.create({
        data: {
          userId: userPemborong.id, // ✅ penerima notifikasi (user pemborong)
          message: notifMessage,
          isRead: false,
        },
        select: {
          id: true,
          userId: true,
          message: true,
          isRead: true,
          createdAt: true,
        },
      });

      console.log("[SELESAI] notif saved =", notifDb);
    } catch (e) {
      console.error("[SELESAI] notif db error:", e);
      // optional: biarkan proses tetap jalan meskipun gagal simpan notifikasi
    }

    // 5️⃣ Kirim push kalau token ada
    let tickets = null;
    if (pemborong?.expo_token) {
      tickets = await sendPush({
        token: pemborong.expo_token,
        title: "Pesanan Selesai",
        body: "Pesanan sudah selesai (SELESAI).",
        metadata: { pesananId: id, status: "SELESAI" },
      });

      console.log("[SELESAI] push tickets =", tickets);
    } else {
      console.warn("[SELESAI] token kosong -> push tidak dikirim");
    }

    return res.json({
      status: "Berhasil",
      message: "Status berhasil diubah",
      push: pemborong?.expo_token ? tickets : "token pemborong tidak ditemukan",
      notif: notifDb ? "tersimpan" : "gagal simpan / skip",
      debug: {
        pesananId: id,
        id_pemborong_di_pesanan: pesanan.id_pemborong, // dianggap userId
        userId: userPemborong.id,
        pemborongId: pemborong?.id ?? null,
        tokenFound: Boolean(pemborong?.expo_token),
        tokenMasked,
        notifId: notifDb?.id ?? null,
      },
    });
  } catch (error) {
    console.error("[SELESAI] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};
/**
 * PATCH /api/v1/pesanan/batal/:id
 */
export const statusBatal = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });

    await prisma.pesanan.update({
      where: { id },
      data: { status: "BATAL" },
    });

    return res.json({ status: "Berhasil", message: "Status berhasil diubah" });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

/**
 * DELETE /api/v1/pesanan/:id
 */
export const deletePesanan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || id <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "id pesanan tidak valid" });

    await prisma.pesanan.delete({ where: { id } });

    return res.json({
      status: "Berhasil",
      message: "Berhasil menghapus pesanan",
    });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

export const uploadBuktiSelesai = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ status: "error", message: "ID invalid" });
    }

    const gambar = req.file;
    if (!gambar) {
      return res
        .status(400)
        .json({ status: "error", message: "File tidak ada" });
    }

    // (opsional) validasi mimetype
    const okTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!okTypes.includes(gambar.mimetype)) {
      return res.status(400).json({
        status: "error",
        message: "File harus gambar (jpg/png/webp)",
      });
    }

    // ✅ ambil pesanan dulu untuk dapat id_pelanggan
    const pesanan = await prisma.pesanan.findUnique({
      where: { id },
      select: { id: true, id_pelanggan: true },
    });

    console.log("[UPLOAD_BUKTI_SELESAI] pesanan =", pesanan);

    if (!pesanan) {
      return res.status(404).json({
        status: "error",
        message: "Pesanan tidak ditemukan",
      });
    }

    if (!pesanan.id_pelanggan) {
      return res.status(400).json({
        status: "error",
        message: "Pesanan tidak memiliki id_pelanggan",
      });
    }

    // bikin nama aman
    const original = gambar.originalname || `bukti_${Date.now()}.jpg`;
    const safe = original.replace(/[^\w.\-]+/g, "_");

    // key folder blob
    const key = `upload/bukti-selesai/${id}/${Date.now()}-${safe}`;

    // upload ke Blob (PUBLIC)
    const { url } = await put(key, gambar.buffer, {
      access: "public",
      contentType: gambar.mimetype,
    });

    // simpan URL blob ke DB
    const updated = await prisma.pesanan.update({
      where: { id },
      data: {
        bukti_selesai: url,
        bukti_selesai_at: new Date(),
      },
    });

    // ==========================
    // ✅ PUSH NOTIF KE PELANGGAN
    // alur: pesanan.id_pelanggan (anggap userId) -> user.id_pelanggan -> pelanggan.expo_token
    // ==========================
    let pushResult = "skip";
    try {
      const userPelanggan = await prisma.user.findUnique({
        where: { id: pesanan.id_pelanggan },
        select: { id: true, id_pelanggan: true },
      });

      console.log("[UPLOAD_BUKTI_SELESAI] userPelanggan =", userPelanggan);

      if (!userPelanggan) {
        pushResult = "user pelanggan tidak ditemukan";
      } else if (!userPelanggan.id_pelanggan) {
        pushResult =
          "user tidak terhubung ke tabel pelanggan (id_pelanggan kosong)";
      } else {
        const pelanggan = await prisma.pelanggan.findUnique({
          where: { id: userPelanggan.id_pelanggan },
          select: { id: true, expo_token: true },
        });

        const tokenMasked = pelanggan?.expo_token
          ? `${pelanggan.expo_token.slice(0, 10)}...${pelanggan.expo_token.slice(-6)}`
          : null;

        console.log("[UPLOAD_BUKTI_SELESAI] pelanggan =", {
          pelangganId: pelanggan?.id ?? null,
          tokenFound: Boolean(pelanggan?.expo_token),
          tokenMasked,
        });

        if (pelanggan?.expo_token) {
          const tickets = await sendPush({
            token: pelanggan.expo_token,
            title: "Bukti Selesai Diupload",
            body: "Pemborong sudah mengupload bukti selesai. Silakan cek pesanan kamu.",
            metadata: {
              pesananId: id,
              type: "BUKTI_SELESAI",
            },
          });

          pushResult = tickets;
          console.log("[UPLOAD_BUKTI_SELESAI] push tickets =", tickets);
        } else {
          pushResult = "expo_token pelanggan tidak ditemukan";
        }
      }
    } catch (e) {
      console.error("[UPLOAD_BUKTI_SELESAI] push error:", e);
      pushResult = `push error: ${e.message}`;
    }

    return res.json({
      status: "sukses",
      message: "Bukti selesai diupload",
      data: updated,
      bukti_selesai: url,
      push: pushResult,
    });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan",
      error: error.message,
    });
  }
};
