// Comprueba la contraseña de la parte privada (variable ADMIN_PASSWORD en Vercel).
import crypto from "crypto";

export function checkAdmin(req, res) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    res.status(500).json({ error: "Falta la variable ADMIN_PASSWORD en Vercel" });
    return false;
  }
  const given = String(req.headers["x-admin-password"] || "");
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: "Contraseña incorrecta", auth: false });
    return false;
  }
  return true;
}

export function checkBlob(res) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.status(500).json({ error: "Falta conectar el almacén Blob en Vercel (Storage → Blob)" });
    return false;
  }
  return true;
}

export const validId = (id) => /^[a-z0-9]{10}$/.test(String(id || ""));
