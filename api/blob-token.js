// Permite subir archivos grandes (vídeos) directamente desde el navegador al almacén Blob.
// Solo con la contraseña de la inmobiliaria.
import { handleUpload } from "@vercel/blob/client";
import { checkAdmin, checkBlob } from "./_auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  if (!checkAdmin(req, res) || !checkBlob(res)) return;
  try {
    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^pisos\/[a-z0-9]{10}\/[a-z0-9-]{1,60}\.(webm|mp4)$/.test(pathname)) throw new Error("Ruta no permitida");
        return { allowedContentTypes: ["video/webm", "video/mp4"], maximumSizeInBytes: 200 * 1024 * 1024, addRandomSuffix: true };
      },
    });
    res.status(200).json(json);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}
