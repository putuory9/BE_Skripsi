import express from "express";
import { Expo } from "expo-server-sdk";
import { authRouter } from "./routes/auth.router.js";
import { userRouter } from "./routes/user.router.js";
import { layananRouter } from "./routes/layanan.router.js";
import { galeryRouter } from "./routes/galery.router.js";
import { pesananRouter } from "./routes/pesanan.router.js";
import { paymentRouter } from "./routes/payment.router.js";
import { pushRouter } from "./routes/push.router.js";
const app = express();
const expo = new Expo();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/user", userRouter);
app.use("/api/v1/layanan", layananRouter);
app.use("/api/v1/galery", galeryRouter);
app.use("/api/v1/pesanan", pesananRouter);
app.use("/api/v1/payment", paymentRouter);
app.use("/api/v1/push", pushRouter);
app.post("/api/push-notification", async (req, res) => {
  const { token, title, body, metadata } = req.body;
  if (!Expo.isExpoPushToken(token)) {
    throw new Error("Invalid push token", 400);
  }
  const message = {
    token: token,
    sound: "deafault",
    title: title,
    body: body,
    data: metadata || {},
  };

  const tickets = await expo.sendPushNotificationsAsync([message]);

  return res.status(200).json(tickets);
});

app.listen(3000, () => {
  console.log("api saya berjalan di http://localhost:3000");
});
