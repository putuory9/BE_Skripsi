import { Router } from "express";
import {
  getNotifikasiByUserId,
  saveExpoToken,
} from "../controller/push.controller.js";

export const pushRouter = Router();

// POST save token
pushRouter.post("/save-token", saveExpoToken);
pushRouter.get("/user/:userId", getNotifikasiByUserId);
