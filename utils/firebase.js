// firebase.js
import admin from "firebase-admin";

let initialized = false;

function parseServiceAccountFromEnv() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_B64;

  if (!encoded || encoded.trim() === "") {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_B64 belum di-set atau kosong di .env"
    );
  }

  let jsonStr;
  try {
    jsonStr = Buffer.from(encoded, "base64").toString("utf8");
  } catch (e) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_B64 tidak valid (gagal decode base64)"
    );
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(jsonStr);
  } catch (e) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_B64 tidak valid (JSON parse gagal)"
    );
  }

  // Pastikan private_key formatnya benar (sering ke-escape jadi \\n)
  if (serviceAccount?.private_key) {
    serviceAccount.private_key = serviceAccount.private_key.replace(
      /\\n/g,
      "\n"
    );
  }

  // Validasi minimal field penting
  const required = ["project_id", "client_email", "private_key"];
  const missing = required.filter((k) => !serviceAccount?.[k]);
  if (missing.length) {
    throw new Error(`Service account kurang field: ${missing.join(", ")}`);
  }

  return serviceAccount;
}

export function initFirebase() {
  // sudah init via flag
  if (initialized) return admin;

  // sudah ada app (mis. hot reload / import ulang)
  if (admin.apps?.length > 0) {
    initialized = true;
    return admin;
  }

  const serviceAccount = parseServiceAccountFromEnv();

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });

  initialized = true;
  console.log("✅ Firebase initialized");
  return admin;
}

// Export admin untuk dipakai di file lain (pastikan initFirebase() dipanggil dulu)
export { admin };
