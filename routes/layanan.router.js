import {Router} from "express"
import { createLayanan, deleteLayanan, getLayanan, getSatuLayanan, updateLayanan } from "../controller/layanan.controller.js";
import { imageUpload } from "../middleware/multer.middleware.js";
export const layananRouter= Router()
layananRouter.get("/", getLayanan);
layananRouter.put("/:id", imageUpload,updateLayanan);
layananRouter.delete("/:id", deleteLayanan);
layananRouter.get("/:id", getSatuLayanan)
layananRouter.post("/", imageUpload, createLayanan)
