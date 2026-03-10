import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { put, del } from "@vercel/blob";
const prisma = new PrismaClient();
export const getUser = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      include: {
        pelanggan: true,
        pemborong: true,
        admin: true,
      },
      orderBy: { id: "desc" }, // opsional
    });

    if (!users || users.length === 0) {
      return res.json({ status: "error", message: "User tidak ditemukan" });
    }

    // tentukan role + ambil profil relasi yang ada
    const result = users.map((u) => {
      let role = null;
      let profile = null;

      if (u.pelanggan) {
        role = "pelanggan";
        profile = u.pelanggan;
      } else if (u.pemborong) {
        role = "pemborong";
        profile = u.pemborong;
      } else if (u.admin) {
        role = "admin";
        profile = u.admin;
      }

      return {
        ...u,
        role,
        profile, // isi dari tabel relasi (pelanggan/pemborong/admin)
      };
    });

    return res.json({
      status: "Berhasil",
      total: result.length,
      data: result,
    });
  } catch (error) {
    console.error(error);
    return res.json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      detail: error?.message,
    });
  }
};

export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.json({
        status: "error",
        message: "ID user wajib diisi",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: Number(id),
      },
      include: {
        pelanggan: true,
        pemborong: true,
        admin: true,
      },
    });

    if (!user) {
      return res.json({
        status: "error",
        message: "User tidak ditemukan",
      });
    }

    let role = null;
    let profile = null;

    if (user.pelanggan) {
      role = "pelanggan";
      profile = user.pelanggan;
    } else if (user.pemborong) {
      role = "pemborong";
      profile = user.pemborong;
    } else if (user.admin) {
      role = "admin";
      profile = user.admin;
    }

    return res.json({
      status: "Berhasil",
      data: {
        ...user,
        role,
        profile,
      },
    });
  } catch (error) {
    console.error(error);
    return res.json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      detail: error?.message,
    });
  }
};

export const updateUser = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      nama,
      email,
      no_hp,
      alamat,
      nama_usaha,
      username,
      status,
      password,
    } = req.body;

    if (!id) {
      return res
        .status(400)
        .json({ status: "error", message: "ID tidak valid" });
    }

    const pickDefined = (obj) =>
      Object.fromEntries(
        Object.entries(obj).filter(([_, v]) => v !== undefined),
      );

    // 1) ambil user (cek id role)
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        id_admin: true,
        id_pemborong: true,
        id_pelanggan: true,
      },
    });

    if (!user) {
      return res
        .status(404)
        .json({ status: "error", message: "User tidak ditemukan" });
    }

    // 2) data update untuk tabel User (hanya field yang ada di User)
    const userData = pickDefined({
      username,
      status,
      password, // kalau kamu mau izinkan update password (pastikan sudah di-hash kalau perlu)
    });

    // 3) transaksi update user + detail role
    const result = await prisma.$transaction(async (tx) => {
      // update user kalau ada perubahan
      const updatedUser =
        Object.keys(userData).length > 0
          ? await tx.user.update({ where: { id }, data: userData })
          : await tx.user.findUnique({ where: { id } });

      let role = null;
      let updatedDetail = null;

      if (user.id_pelanggan) {
        role = "pelanggan";

        const pelangganData = pickDefined({
          nama,
          email,
          no_hp,
          alamat,
        });

        updatedDetail =
          Object.keys(pelangganData).length > 0
            ? await tx.pelanggan.update({
                where: { id: user.id_pelanggan },
                data: pelangganData,
              })
            : await tx.pelanggan.findUnique({
                where: { id: user.id_pelanggan },
              });
      } else if (user.id_pemborong) {
        role = "pemborong";

        const pemborongData = pickDefined({
          nama,
          email,
          no_hp,
          alamat,
          nama_usaha,
        });

        updatedDetail =
          Object.keys(pemborongData).length > 0
            ? await tx.pemborong.update({
                where: { id: user.id_pemborong },
                data: pemborongData,
              })
            : await tx.pemborong.findUnique({
                where: { id: user.id_pemborong },
              });
      } else if (user.id_admin) {
        role = "admin";

        const adminData = pickDefined({
          nama,
          email,
          no_hp,
        });

        updatedDetail =
          Object.keys(adminData).length > 0
            ? await tx.admin.update({
                where: { id: user.id_admin },
                data: adminData,
              })
            : await tx.admin.findUnique({ where: { id: user.id_admin } });
      } else {
        // user tidak punya role detail (opsional)
        role = "unknown";
        updatedDetail = null;
      }

      return { updatedUser, role, updatedDetail };
    });

    return res.json({
      status: "Berhasil",
      data: {
        user: result.updatedUser,
        role: result.role,
        detail: result.updatedDetail,
      },
    });
  } catch (error) {
    console.error("UPDATE USER ERROR:", error);
    return res.status(400).json({
      status: "error",
      message: "terjadi kesalahan tidak terduga",
      error: {
        name: error?.name,
        message: error?.message,
        meta: error?.meta,
      },
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!id) {
      return res
        .status(400)
        .json({ status: "error", message: "ID tidak valid" });
    }

    // 1) ambil user dulu untuk tahu role mana yang terhubung
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        id_admin: true,
        id_pemborong: true,
        id_pelanggan: true,
      },
    });

    if (!user) {
      return res
        .status(404)
        .json({ status: "error", message: "User tidak ditemukan" });
    }

    // 2) hapus dalam transaksi
    await prisma.$transaction(async (tx) => {
      // hapus detail role dulu (kalau ada)
      if (user.id_admin) {
        await tx.admin.delete({ where: { id: user.id_admin } });
      }

      if (user.id_pemborong) {
        await tx.pemborong.delete({ where: { id: user.id_pemborong } });
      }

      if (user.id_pelanggan) {
        await tx.pelanggan.delete({ where: { id: user.id_pelanggan } });
      }

      // baru hapus user
      await tx.user.delete({ where: { id } });
    });

    return res.json({
      status: "Berhasil",
      message: "Berhasil menghapus user beserta data relasinya",
    });
  } catch (error) {
    console.error("DELETE USER ERROR:", error);
    return res.status(400).json({
      status: "error",
      message: "terjadi kesalahan tidak terduga",
      error: {
        name: error?.name,
        message: error?.message,
        meta: error?.meta,
      },
    });
  }
};

export const updateProfileGambar = async (req, res) => {
  try {
    const id = Number(req.params.id); // /user/gambar/:id
    const gambar = req.file;

    // ===== validasi =====
    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "id user tidak valid" });
    }

    if (!gambar) {
      return res
        .status(400)
        .json({ status: "error", message: "File gambar tidak ada" });
    }

    // (opsional) validasi mime
    const okTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!okTypes.includes(gambar.mimetype)) {
      return res.status(400).json({
        status: "error",
        message: "File harus gambar (jpg/png/webp)",
      });
    }

    // ===== cek user dulu =====
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, gambar: true },
    });

    if (!user) {
      return res
        .status(404)
        .json({ status: "error", message: "User tidak ditemukan" });
    }

    // ===== buat nama aman + key folder =====
    const original = gambar.originalname || `profile_${Date.now()}.jpg`;
    const safe = original.replace(/[^\w.\-]+/g, "_");
    const key = `upload/profile/${id}/${Date.now()}-${safe}`;

    // ===== upload ke blob =====
    const { url } = await put(key, gambar.buffer, {
      access: "public",
      contentType: gambar.mimetype,
    });

    // ===== update field gambar di user =====
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { gambar: url },
      select: {
        id: true,
        username: true,
        email: true,
        status: true,
        gambar: true,
        updated_at: true,
      },
    });

    return res.json({
      status: "Berhasil",
      message: "Gambar profile berhasil diupdate",
      data: updatedUser,
    });
  } catch (error) {
    console.log("[UPDATE_PROFILE_GAMBAR] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

export const deleteProfileGambar = async (req, res) => {
  try {
    const id = Number(req.params.id); // /user/gambar/:id

    // ===== validasi =====
    if (!id || id <= 0) {
      return res
        .status(400)
        .json({ status: "error", message: "id user tidak valid" });
    }

    // ===== cek user + ambil url gambar =====
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, gambar: true },
    });

    if (!user) {
      return res
        .status(404)
        .json({ status: "error", message: "User tidak ditemukan" });
    }

    if (!user.gambar) {
      return res.json({
        status: "Berhasil",
        message: "Tidak ada gambar profile untuk dihapus",
        data: { id: user.id, gambar: null },
      });
    }

    // ===== hapus file di blob =====
    // del() menerima URL blob yang sebelumnya kamu simpan di DB
    await del(user.gambar);

    // ===== set gambar = null di DB =====
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { gambar: null },
      select: {
        id: true,
        username: true,
        email: true,
        status: true,
        gambar: true,
        updated_at: true,
      },
    });

    return res.json({
      status: "Berhasil",
      message: "Gambar profile berhasil dihapus",
      data: updatedUser,
    });
  } catch (error) {
    console.log("[DELETE_PROFILE_GAMBAR] ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};

const ALLOWED_ROLES = ["admin", "pemborong"];
export const createUserByRole = async (req, res) => {
  try {
    const {
      role, // ✅ "admin" | "pemborong"
      nama,
      email,
      username,
      password,

      // khusus pemborong (opsional)
      no_hp,
      nama_usaha,
      alamat,

      // khusus admin (opsional)
      // contoh field kalau model Admin kamu punya (sesuaikan):
      // no_hp_admin,
    } = req.body;

    // ===== VALIDASI ROLE =====
    const roleClean = String(role || "")
      .trim()
      .toLowerCase();
    if (!ALLOWED_ROLES.includes(roleClean)) {
      return res.json({
        status: "error",
        message: `Role harus: ${ALLOWED_ROLES.join(" / ")}`,
      });
    }

    // ===== VALIDASI WAJIB =====
    if (!nama || !String(nama).trim())
      return res.json({ status: "error", message: "Nama wajib diisi" });

    if (!email || !String(email).trim())
      return res.json({ status: "error", message: "Email wajib diisi" });

    if (!username || !String(username).trim())
      return res.json({ status: "error", message: "Username wajib diisi" });

    if (!password || !String(password).trim())
      return res.json({ status: "error", message: "Password wajib diisi" });

    const namaClean = String(nama).trim();
    const emailClean = String(email).trim().toLowerCase();
    const usernameClean = String(username).trim();
    const passwordClean = String(password).trim();

    // ===== CEK UNIK GLOBAL (USER) =====
    const [existsUsername, existsUserEmail] = await Promise.all([
      prisma.user.findFirst({ where: { username: usernameClean } }),
      prisma.user.findFirst({ where: { email: emailClean } }),
    ]);

    if (existsUsername)
      return res.json({ status: "error", message: "Username sudah digunakan" });

    if (existsUserEmail)
      return res.json({
        status: "error",
        message: "Email sudah digunakan user",
      });

    // ===== CEK UNIK SESUAI ROLE =====
    if (roleClean === "pemborong") {
      const existsPemborongEmail = await prisma.pemborong.findFirst({
        where: { email: emailClean },
      });
      if (existsPemborongEmail) {
        return res.json({
          status: "error",
          message: "Email sudah digunakan pemborong",
        });
      }

      if (no_hp && String(no_hp).trim()) {
        const hpClean = String(no_hp).trim();
        const existsHp = await prisma.pemborong.findFirst({
          where: { no_hp: hpClean },
        });
        if (existsHp)
          return res.json({
            status: "error",
            message: "No HP sudah digunakan",
          });
      }
    }

    if (roleClean === "admin") {
      // ⚠️ kalau model Admin kamu punya email unique:
      const existsAdminEmail = await prisma.admin.findFirst({
        where: { email: emailClean },
      });
      if (existsAdminEmail) {
        return res.json({
          status: "error",
          message: "Email sudah digunakan admin",
        });
      }
    }

    // ===== HASH PASSWORD =====
    const hashed = await bcrypt.hash(passwordClean, 10);

    // ===== TRANSACTION: buat entity role + user =====
    const createdUser = await prisma.$transaction(async (tx) => {
      if (roleClean === "pemborong") {
        const pemborong = await tx.pemborong.create({
          data: {
            nama: namaClean,
            email: emailClean,
            no_hp: no_hp ? String(no_hp).trim() : null,
            nama_usaha: nama_usaha ? String(nama_usaha).trim() : null,
            alamat: alamat ? String(alamat).trim() : null,
          },
        });

        const user = await tx.user.create({
          data: {
            username: usernameClean,
            email: emailClean,
            password: hashed,
            status: "pemborong",
            id_pemborong: pemborong.id,
          },
          include: { pemborong: true },
        });

        return user;
      }

      if (roleClean === "admin") {
        // ⚠️ sesuaikan field Admin kamu di schema
        const admin = await tx.admin.create({
          data: {
            nama: namaClean,
            email: emailClean,
            // no_hp: no_hp_admin ? String(no_hp_admin).trim() : null,
          },
        });

        const user = await tx.user.create({
          data: {
            username: usernameClean,
            email: emailClean,
            password: hashed,
            status: "admin",
            id_admin: admin.id,
          },
          include: { admin: true },
        });

        return user;
      }

      // should never happen
      throw new Error("Role tidak didukung");
    });

    return res.json({
      status: "Berhasil",
      message: `User ${roleClean} berhasil ditambahkan`,
      data: createdUser,
    });
  } catch (error) {
    console.log("createUserByRole error:", error);
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tidak terduga",
      error: error.message,
    });
  }
};
