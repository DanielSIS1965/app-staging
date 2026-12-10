// Parte privada: publicar un piso (POST), listar los publicados (GET) y despublicar (DELETE ?id=).
import { put, list, del } from "@vercel/blob";
import { checkAdmin, checkBlob, validId } from "./_auth.js";

async function allBlobs(prefix) {
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}

export default async function handler(req, res) {
  if (!checkAdmin(req, res) || !checkBlob(res)) return;
  try {
    if (req.method === "POST") {
      const p = req.body || {};
      if (!validId(p.id)) return res.status(400).json({ error: "Id de piso no válido" });
      if (!Array.isArray(p.rooms) || !p.rooms.length) return res.status(400).json({ error: "El piso no tiene fotos" });
      const piso = {
        id: p.id,
        titulo: String(p.titulo || "Piso").slice(0, 120),
        anuncio: String(p.anuncio || "").slice(0, 5000),
        contacto: { nombre: String(p.contacto?.nombre || "").slice(0, 80), telefono: String(p.contacto?.telefono || "").slice(0, 30), email: String(p.contacto?.email || "").slice(0, 120) },
        estilos: (p.estilos || []).map(String).slice(0, 10),
        rooms: p.rooms.slice(0, 30).map((r) => ({ nombre: String(r.nombre || "").slice(0, 40), antes: String(r.antes || ""), estilos: r.estilos || {} })),
        video: /^https?:\/\//.test(p.video || "") ? String(p.video).slice(0, 600) : "",
        clips: (Array.isArray(p.clips) ? p.clips : []).filter((c) => /^https?:\/\//.test(c?.url || "")).slice(0, 30).map((c) => ({ nombre: String(c.nombre || "").slice(0, 40), url: String(c.url).slice(0, 600) })),
        publicado: new Date().toISOString(),
      };
      await put(`pisos/${piso.id}/piso.json`, JSON.stringify(piso), { access: "public", contentType: "application/json", allowOverwrite: true, addRandomSuffix: false, cacheControlMaxAge: 60 });
      return res.status(200).json({ ok: true, id: piso.id });
    }
    if (req.method === "GET") {
      const blobs = (await allBlobs("pisos/")).filter((b) => b.pathname.endsWith("/piso.json"));
      const pisos = await Promise.all(blobs.map(async (b) => {
        try { const j = await (await fetch(b.url, { cache: "no-store" })).json(); return { id: j.id, titulo: j.titulo, publicado: j.publicado, fotos: j.rooms.length, portada: j.rooms[0]?.estilos?.[j.estilos[0]] || j.rooms[0]?.antes }; }
        catch { return null; }
      }));
      return res.status(200).json({ pisos: pisos.filter(Boolean).sort((a, b) => (b.publicado || "").localeCompare(a.publicado || "")) });
    }
    if (req.method === "DELETE") {
      const id = req.query?.id;
      if (!validId(id)) return res.status(400).json({ error: "Id de piso no válido" });
      const blobs = await allBlobs(`pisos/${id}/`);
      if (blobs.length) await del(blobs.map((b) => b.url));
      return res.status(200).json({ ok: true, borrados: blobs.length });
    }
    res.status(405).json({ error: "Método no permitido" });
  } catch (e) {
    res.status(500).json({ error: "Error del almacén: " + e.message });
  }
}
