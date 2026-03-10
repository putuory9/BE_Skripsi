import { createSnapTransaction } from "../utils/midtrans.js";
import { generateOrderId } from "../utils/orderId.js";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const createCheckout = async (req, res) => {
  try {
    const id = Number(req.params.id); // id user (pelanggan)
    if (!id || id <= 0) {
      return res.status(401).json({
        status: "error",
        message: "Unauthenticated",
      });
    }

    // ✅ GANTI: pengguna ➜ user
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(401).json({
        status: "error",
        message: "User tidak ditemukan",
      });
    }

    const {
      id_pesanan,
      jumlah,
      items = [],
      callback = {},
      order_prefix = "order",
    } = req.body;

    if (!id_pesanan)
      return res
        .status(400)
        .json({ status: "error", message: "id_pesanan wajib diisi" });

    if (!jumlah || Number(jumlah) <= 0)
      return res
        .status(400)
        .json({ status: "error", message: "Total wajib diisi" });

    if (!Array.isArray(items) || items.length === 0)
      return res
        .status(400)
        .json({ status: "error", message: "Items wajib diisi" });

    // ✅ pastikan pesanan ada
    const pesanan = await prisma.pesanan.findUnique({
      where: { id: Number(id_pesanan) },
    });

    if (!pesanan) {
      return res
        .status(404)
        .json({ status: "error", message: "Pesanan tidak ditemukan" });
    }

    // ✅ pastikan pesanan milik user ini
    if (Number(pesanan.id_pelanggan) !== Number(id)) {
      return res.status(403).json({
        status: "error",
        message: "Pesanan bukan milik user ini",
      });
    }

    const orderId = generateOrderId(order_prefix);

    // ✅ simpan pembayaran
    const pembayaran = await prisma.pembayaran.create({
      data: {
        orderId,
        jumlah: Number(jumlah),
        id_pesanan: Number(id_pesanan),
        status: "PENDING",
      },
    });

    // ✅ payload Midtrans (PERHATIAN: item_details, bukan items_details)
    const payLoad = {
      transaction_details: {
        order_id: orderId,
        gross_amount: Number(jumlah),
      },
      item_details: items.map((i) => ({
        name: String(i.name),
        price: Number(i.price),
        quantity: Number(i.quantity || 1),
      })),
      customer_details: {
        email: user.email,
        first_name: user.nama,
      },
      callbacks: callback,
      credit_card: { secure: true },
    };

    const { token, redirect_url } = await createSnapTransaction(payLoad);

    await prisma.pembayaran.update({
      where: { id: pembayaran.id },
      data: {
        snapToken: token,
        redirectUrl: redirect_url,
      },
    });

    return res.json({
      status: "Sukses",
      orderId,
      token,
      redirect_url,
    });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      message: "Terjadi kesalahan tak terduga",
      error: error.message,
    });
  }
};

export const handleNotification = async (req, res) => {
  try {
    const { order_id, transaction_status, payment_type, froud_status } =
      req.body;
    let newStatus = "PENDING";
    switch (transaction_status) {
      case "capture":
        newStatus = froud_status === "challenge" ? "CHALLENGE" : "PAID";
        break;
      case "settlement":
        newStatus = "PAID";
        break;
      case "pending":
        newStatus = "PENDING";
        break;
      case "deny":
      case "cancel":
        newStatus = "FAILED";
        break;
      case "expire":
        newStatus = "EXPIRE";
        break;
      case "refund":
        newStatus = "REFUND";
        break;
      default:
        newStatus = "PENDING";
    }
    await prisma.pembayaran.update({
      where: { orderId: order_id },
      data: {
        status: newStatus,
        paymentType: payment_type,
        froudStatus: froud_status,
      },
    });
    return res.json({ status: "Berhasil", received: true });
  } catch (error) {
    res.json({ status: "error", message: "terjasi kesalahan tak terduga" });
  }
};
