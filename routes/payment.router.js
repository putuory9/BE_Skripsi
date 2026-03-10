import { Router } from "express";
import { createCheckout, handleNotification } from "../controller/payment.controller.js";
import { validateMidtransSignature } from "../middleware/mistrans.middleware.js";

export const paymentRouter = Router()

paymentRouter.post("/checkout/:id", createCheckout)
paymentRouter.post("/payment/notification", validateMidtransSignature, handleNotification)
