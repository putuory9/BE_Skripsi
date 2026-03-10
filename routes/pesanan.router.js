import { Router } from "express";
import {
  createPesanan,
  deletePesanan,
  getPesanan,
  statusBatal,
  statusDijadwalkan,
  statusMenungguBayar,
  statusProses,
  statusSelesai,
  statusSudahBayar,
  uploadBuktiSelesai,
} from "../controller/pesanan.controller.js";
import { imageUpload } from "../middleware/multer.middleware.js";
export const pesananRouter = Router();
pesananRouter.get("/", getPesanan);
pesananRouter.post("/", createPesanan);
pesananRouter.delete("/:id", deletePesanan);
pesananRouter.patch("/sudah-bayar/:id", statusSudahBayar);
pesananRouter.patch("/menunggu-bayar/:id", statusMenungguBayar);
pesananRouter.patch("/dijadwalkan/:id", statusDijadwalkan);
pesananRouter.patch("/diproses/:id", statusProses);
pesananRouter.patch("/selesai/:id", statusSelesai);
pesananRouter.patch("/batal/:id", statusBatal);
pesananRouter.patch("/bukti-selesai/:id", imageUpload, uploadBuktiSelesai);
