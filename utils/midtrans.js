import axios from "axios";
import CryptoJS from "crypto-js";

const authHeader = () => {
    const token = Buffer.from(`${process.env.MIDTRANS_SERVER_KEY}:`).toString("base64");
    return `Basic ${token}`;
};

export const createSnapTransaction = async(payLoad)=> {
    const url = `${process.env.MIDTRANS_BASE_URL}/snap/v1/transactions`;
    const res = await axios.post(url, payLoad, { headers:{
        Authorization: authHeader(),
        "Content-Type": "application/json",
    }})
    return res.data
}

export const verifyMidtransSignature = (order_id, status_code, gross_amount, signature_key)=> {
   const raw = `${order_id}${status_code}${gross_amount}${process.env.MIDTRANS_SERVER_KEY}`
   const expected = CryptoJS.SHA512(raw).toString();
   return expected === signature_key 
}