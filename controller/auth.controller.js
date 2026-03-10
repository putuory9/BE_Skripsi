import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
const prisma = new PrismaClient();

export const register = async (req, res) => {
  try {
    const { username, password, status, nama, email, no_hp, alamat } = req.body;

    // ===== VALIDASI =====
    if (!username || String(username).trim() === "") {
      return res.json({ status: "error", message: "username wajib diisi!!!" });
    }
    if (!password || String(password).trim() === "") {
      return res.json({ status: "error", message: "password wajib diisi!!!" });
    }
    if (!status || String(status).trim() === "") {
      return res.json({
        status: "error",
        message: "status wajib diisi!!! (admin/pemborong/pelanggan)",
      });
    }
    if (!nama || String(nama).trim() === "") {
      return res.json({ status: "error", message: "nama wajib diisi!!!" });
    }
    if (!email || String(email).trim() === "") {
      return res.json({ status: "error", message: "email wajib diisi!!!" });
    }
    if (!no_hp || String(no_hp).trim() === "") {
      return res.json({ status: "error", message: "no_hp wajib diisi!!!" });
    }

    // normalisasi role
    const role = String(status).trim().toLowerCase();
    const allowed = ["admin", "pemborong", "pelanggan"];
    if (!allowed.includes(role)) {
      return res.json({
        status: "error",
        message: "status tidak valid! gunakan: admin / pemborong / pelanggan",
      });
    }

    // alamat WAJIB untuk pelanggan & pemborong
    if (["pelanggan", "pemborong"].includes(role)) {
      if (!alamat || String(alamat).trim() === "") {
        return res.json({
          status: "error",
          message: "alamat wajib diisi untuk pelanggan & pemborong",
        });
      }
    }

    // ===== HASH PASSWORD =====
    const hashPassword = await bcrypt.hash(String(password), 12);

    // ===== TRANSACTION =====
    const result = await prisma.$transaction(async (tx) => {
      // cek username
      const existing = await tx.user.findUnique({
        where: { username: String(username).trim() },
      });
      if (existing) throw new Error("username sudah digunakan");

      let adminId = null;
      let pemborongId = null;
      let pelangganId = null;

      // ===== CREATE DETAIL =====
      if (role === "admin") {
        const admin = await tx.admin.create({
          data: {
            nama: String(nama).trim(),
            email: String(email).trim(),
            no_hp: String(no_hp).trim(),
          },
        });
        adminId = admin.id;
      } else if (role === "pemborong") {
        const pemborong = await tx.pemborong.create({
          data: {
            nama: String(nama).trim(),
            email: String(email).trim(),
            no_hp: String(no_hp).trim(),
            alamat: String(alamat).trim(),
          },
        });
        pemborongId = pemborong.id;
      } else if (role === "pelanggan") {
        const pelanggan = await tx.pelanggan.create({
          data: {
            nama: String(nama).trim(),
            email: String(email).trim(),
            no_hp: String(no_hp).trim(),
            alamat: String(alamat).trim(),
          },
        });
        pelangganId = pelanggan.id;
      }

      // ===== CREATE USER (INI YANG DIPERBAIKI) =====
      const user = await tx.user.create({
        data: {
          username: String(username).trim(),
          password: hashPassword,
          status: role, // simpan status sesuai input (sudah dinormalisasi)
          id_admin: adminId,
          id_pemborong: pemborongId,
          id_pelanggan: pelangganId,
        },
        include: {
          admin: true,
          pemborong: true,
          pelanggan: true,
        },
      });

      return user;
    });

    return res.json({
      status: "Berhasil",
      message: "Berhasil Membuat user",
      data: result,
    });
  } catch (error) {
    return res.json({
      status: "error",
      message: error.message,
    });
  }
};

export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    // Validasi
    if (!identifier || identifier.trim() === "") {
      return res.json({
        status: "error",
        message: "username atau email wajib diisi!!!",
      });
    }

    if (!password || password.trim() === "") {
      return res.json({
        status: "error",
        message: "password wajib diisi!!!",
      });
    }

    const input = identifier.trim();

    // Cari user berdasarkan username ATAU email
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: input }, { email: input }],
      },
      include: {
        admin: true,
        pemborong: true,
        pelanggan: true,
      },
    });

    if (!user) {
      return res.json({
        status: "error",
        message: "username/email salah!!!",
      });
    }

    // Cek password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.json({
        status: "error",
        message: "password salah!!!",
      });
    }

    // Generate JWT
    const accessToken = jwt.sign(
      {
        sub: user.id,
        username: user.username,
        email: user.email,
      },
      "MA0wQBavUf8ZyeGgSyHV/DPi77Y=",
      { expiresIn: "15m" },
    );

    // Set cookie
    res.cookie("accessToken", accessToken, {
      httpOnly: true,
      maxAge: 15 * 60 * 1000,
      path: "/",
    });

    // Tentukan role
    let role = null;
    let profile = null;

    if (user.id_admin) {
      role = "admin";
      profile = user.admin;
    } else if (user.id_pemborong) {
      role = "pemborong";
      profile = user.pemborong;
    } else if (user.id_pelanggan) {
      role = "pelanggan";
      profile = user.pelanggan;
    }

    return res.json({
      status: "Berhasil",
      message: "Berhasil Login!!!",
      token: accessToken,
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role,
        profile,
      },
    });
  } catch (error) {
    return res.json({
      status: "error",
      message: error.message,
    });
  }
};

export const logout = async (req, res) => {
  res.clearCookie("accessToken", { path: "/" });
  return res.json({ status: "Berhasil", message: "Berhasil Logout" });
};

function genOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString(); // 6 digit
}

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || email.trim() === "") {
      return res.status(400).json({
        status: "error",
        message: "Email wajib diisi.",
      });
    }

    const emailNorm = email.trim().toLowerCase();

    // 1) Cari email di 3 tabel (jalan paralel biar cepat)
    const [admin, pemborong, pelanggan] = await Promise.all([
      prisma.admin.findUnique({ where: { email: emailNorm } }),
      prisma.pemborong.findUnique({ where: { email: emailNorm } }),
      prisma.pelanggan.findUnique({ where: { email: emailNorm } }),
    ]);

    // Kalau tidak ada di mana pun: tetap balas OK (biar aman)
    if (!admin && !pemborong && !pelanggan) {
      return res.json({
        status: "ok",
        message: "Jika email terdaftar, OTP akan dikirim.",
      });
    }

    // 2) Tentukan user yang terkait dari salah satu role yang ketemu
    // (prioritas admin > pemborong > pelanggan, bisa kamu ubah)
    let user = null;

    if (admin) {
      user = await prisma.user.findFirst({
        where: { id_admin: admin.id },
      });
    } else if (pemborong) {
      user = await prisma.user.findFirst({
        where: { id_pemborong: pemborong.id },
      });
    } else if (pelanggan) {
      user = await prisma.user.findFirst({
        where: { id_pelanggan: pelanggan.id },
      });
    }

    // kalau data relasi belum rapih (email ada tapi user belum terhubung)
    if (!user) {
      return res.json({
        status: "ok",
        message: "Jika email terdaftar, OTP akan dikirim.",
      });
    }

    // 3) Generate OTP + simpan di tabel user
    const otp = genOtp();
    const otpHashed = await bcrypt.hash(otp, 10);
    const expiredAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id }, // ✅ update by id (pasti unik)
      data: {
        resetOtp: otpHashed,
        resetOtpExpiredAt: expiredAt,
      },
    });

    console.log("OTP Reset Password:", otp); // DEV ONLY

    return res.json({
      status: "ok",
      message: "Jika email terdaftar, OTP akan dikirim.",
    });
  } catch (err) {
    console.error("forgotPassword error:", err);
    return res.status(500).json({
      status: "error",
      message: "Server error.",
    });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        status: "error",
        message: "Email, OTP, dan password baru wajib diisi.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Password minimal 6 karakter.",
      });
    }

    const emailNorm = email.trim().toLowerCase();

    // 1) Cari email di 3 tabel role
    const [admin, pemborong, pelanggan] = await Promise.all([
      prisma.admin.findUnique({ where: { email: emailNorm } }),
      prisma.pemborong.findUnique({ where: { email: emailNorm } }),
      prisma.pelanggan.findUnique({ where: { email: emailNorm } }),
    ]);

    // kalau email gak ada di mana pun, jangan bocorkan
    if (!admin && !pemborong && !pelanggan) {
      return res.status(400).json({
        status: "error",
        message: "OTP atau email tidak valid.",
      });
    }

    // 2) Ambil user yang terkait
    let user = null;

    if (admin) {
      user = await prisma.user.findFirst({ where: { id_admin: admin.id } });
    } else if (pemborong) {
      user = await prisma.user.findFirst({
        where: { id_pemborong: pemborong.id },
      });
    } else if (pelanggan) {
      user = await prisma.user.findFirst({
        where: { id_pelanggan: pelanggan.id },
      });
    }

    if (!user || !user.resetOtp || !user.resetOtpExpiredAt) {
      return res.status(400).json({
        status: "error",
        message: "Permintaan reset tidak valid atau OTP belum dibuat.",
      });
    }

    // 3) cek expired
    if (new Date() > new Date(user.resetOtpExpiredAt)) {
      return res.status(400).json({
        status: "error",
        message: "OTP sudah kedaluwarsa.",
      });
    }

    // 4) validasi OTP
    const otpValid = await bcrypt.compare(otp.trim(), user.resetOtp);
    if (!otpValid) {
      return res.status(400).json({
        status: "error",
        message: "OTP salah.",
      });
    }

    // 5) update password user
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: user.id }, // ✅ update by id (unik)
      data: {
        password: hashedNewPassword,
        resetOtp: null,
        resetOtpExpiredAt: null,
      },
    });

    return res.json({
      status: "ok",
      message: "Password berhasil direset. Silakan login.",
    });
  } catch (err) {
    console.error("resetPassword error:", err);
    return res.status(500).json({
      status: "error",
      message: "Server error.",
    });
  }
};
