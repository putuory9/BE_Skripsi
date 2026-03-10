import { Router } from "express";
import {
  createUserByRole,
  deleteProfileGambar,
  deleteUser,
  getUser,
  getUserById,
  updateProfileGambar,
  updateUser,
} from "../controller/user.controller.js";
import { imageUpload } from "../middleware/multer.middleware.js";
export const userRouter = Router();
userRouter.get("/", getUser);
userRouter.put("/:id", updateUser);
userRouter.delete("/:id", deleteUser);
userRouter.get("/:id", getUserById);
userRouter.patch("/gambar/:id", imageUpload, updateProfileGambar);
userRouter.delete("/gambar/:id", deleteProfileGambar);
userRouter.post("/role", createUserByRole);
