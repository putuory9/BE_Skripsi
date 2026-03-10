import { verifyMidtransSignature } from "../utils/midtrans.js";

export const validateMidtransSignature = (req, res, next)=> {
    const {order_id, status_code, jumlah, signature_key}= req.body
    if(!order_id || !status_code || !jumlah || !signature_key) return res.json ({status: "error", message: "invalid notification payload"})
    const valid = verifyMidtransSignature({order_id, status_code, jumlah, signature_key})
    if(!valid) return res.json ({status: "error", message: "invalid signature"});
    next()
}