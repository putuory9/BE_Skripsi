import { PrismaClient } from "@prisma/client";
import { Expo } from "expo-server-sdk";

export const expo = new Expo();
const prisma = new PrismaClient();

// ✅ Simpan / Update Expo Token
export const saveExpoToken = async (req, res) => {
  try {
    const { user_id, expo_token } = req.body;

    // ===== Validasi =====
    if (!user_id) {
      return res.status(400).json({
        status: "error",
        message: "user_id wajib diisi",
      });
    }

    if (!expo_token) {
      return res.status(400).json({
        status: "error",
        message: "expo_token wajib diisi",
      });
    }

    const uid = Number(user_id);
    if (!uid || uid <= 0) {
      return res.status(400).json({
        status: "error",
        message: "user_id tidak valid",
      });
    }

    const tokenMasked =
      typeof expo_token === "string" && expo_token.length > 16
        ? `${expo_token.slice(0, 10)}...${expo_token.slice(-6)}`
        : "***";

    console.log("[SAVE_EXPO_TOKEN] user_id =", uid);
    console.log("[SAVE_EXPO_TOKEN] expo_token (masked) =", tokenMasked);

    // ===== Cek user + ambil role id =====
    const user = await prisma.user.findUnique({
      where: { id: uid },
      select: {
        id: true,
        id_admin: true,
        id_pemborong: true,
        id_pelanggan: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        status: "error",
        message: "User tidak ditemukan",
      });
    }

    console.log("[SAVE_EXPO_TOKEN] user role ids =", {
      id_admin: user.id_admin,
      id_pemborong: user.id_pemborong,
      id_pelanggan: user.id_pelanggan,
    });

    let updated = null;
    let target = null;

    // ✅ Prioritas: Pelanggan -> Admin -> Pemborong (silakan ubah jika mau)
    if (user.id_pelanggan) {
      target = "pelanggan";
      updated = await prisma.pelanggan.update({
        where: { id: user.id_pelanggan },
        data: { expo_token },
        select: { id: true, expo_token: true },
      });
    } else if (user.id_admin) {
      target = "admin";
      updated = await prisma.admin.update({
        where: { id: user.id_admin },
        data: { expo_token },
        select: { id: true, expo_token: true },
      });
    } else if (user.id_pemborong) {
      target = "pemborong";
      updated = await prisma.pemborong.update({
        where: { id: user.id_pemborong },
        data: { expo_token },
        select: { id: true, expo_token: true },
      });
    } else {
      return res.status(400).json({
        status: "error",
        message:
          "User tidak memiliki role (id_pelanggan/id_admin/id_pemborong kosong)",
      });
    }

    console.log("[SAVE_EXPO_TOKEN] saved to =", target, "id =", updated?.id);

    return res.json({
      status: "success",
      message: `Expo token berhasil disimpan ke tabel ${target}`,
      debug: {
        userId: user.id,
        target,
        targetId: updated?.id ?? null,
        tokenMasked,
      },
    });
  } catch (error) {
    console.error("[SAVE_EXPO_TOKEN] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
};

export const sendPush = async ({ token, title, body, metadata }) => {
  if (!Expo.isExpoPushToken(token)) {
    throw new Error("Invalid push token");
  }

  const message = {
    to: token,
    title: title,
    sound: "deafault",
    body: body,
    data: metadata || {},
  };

  const tickets = await expo.sendPushNotificationsAsync([message]);
  return tickets;
};

export const getNotifikasiByUserId = async (req, res) => {
  try {
    const userId = Number(req.params.userId);

    if (!Number.isFinite(userId) || userId <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "userId tidak valid" });
    }

    // optional filter: ?isRead=true/false
    const isReadQuery = req.query.isRead;
    let isReadFilter = undefined;

    if (isReadQuery !== undefined) {
      const v = String(isReadQuery).toLowerCase().trim();
      if (v === "true" || v === "1") isReadFilter = true;
      else if (v === "false" || v === "0") isReadFilter = false;
      else {
        return res.status(400).json({
          status: "error",
          message: "Query isRead harus true/false atau 1/0",
        });
      }
    }

    const data = await prisma.notifikasi.findMany({
      where: {
        userId,
        ...(isReadFilter !== undefined ? { isRead: isReadFilter } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userId: true,
        message: true,
        isRead: true,
        createdAt: true,
      },
    });

    // Optional: jumlah unread
    const unreadCount = await prisma.notifikasi.count({
      where: { userId, isRead: false },
    });

    return res.status(200).json({
      status: "success",
      unreadCount,
      data,
    });
  } catch (error) {
    console.error("[GET_NOTIFIKASI] error:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};
