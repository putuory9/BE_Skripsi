import { Router } from "express";
import {
  createGalery,
  deleteGalery,
  getGalery,
  updateGalery,
} from "../controller/galery.controller.js";
import { imageUpload } from "../middleware/multer.middleware.js";
export const galeryRouter = Router();
galeryRouter.get("/", getGalery);
galeryRouter.post("/", imageUpload, createGalery);
galeryRouter.put("/:id", imageUpload, updateGalery);
galeryRouter.delete("/:id", deleteGalery);
