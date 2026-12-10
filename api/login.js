// Comprueba la contraseña sin gastar nada.
import { checkAdmin } from "./_auth.js";
export default function handler(req, res) {
  if (!checkAdmin(req, res)) return;
  res.status(200).json({ ok: true });
}
