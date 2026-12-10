// Parte privada: menú por pestañas, "Mi empresa", vídeo recorrido (gratis) y clips con IA.
// Usa las variables globales de index.html: photos, results, style, STYLES, ROOMS, api, $, roomLabel, pisoId, newId, PW.

let vaBusy = false;
let videoA = null; // { blob, url, style, uploadedUrl }
const clips = {};  // clips[photoId] = { status: "loading"|"ok"|"error", url, error, style }

// ---------- Pestañas ----------
function showTab(tab) {
  const valid = [...document.querySelectorAll("#tabs a")].map((a) => a.dataset.tab);
  if (!valid.includes(tab)) tab = "fotos";
  document.querySelectorAll("main [data-tab]").forEach((s) => s.classList.toggle("tab-off", s.dataset.tab !== tab));
  document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  if (tab === "pisos") loadMine();
  if (tab === "video") refreshVideoUI();
  window.scrollTo({ top: 0 });
}
(() => { const st = document.createElement("style"); st.textContent = ".tab-off{display:none !important}"; document.head.append(st); })();
window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
showTab(location.hash.slice(1));

// ---------- Mi empresa ----------
let EMP = {};
const EMP_FIELDS = { nombre: "eNombre", telefono: "eTelefono", email: "eEmail", direccion: "eDireccion", maps: "eMaps", titular: "eTitular", nif: "eNif", emailLegal: "eEmailLegal", domicilio: "eDomicilio", registro: "eRegistro" };
const empMaps = (c) => c.maps || (c.direccion ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(c.direccion) : "");

function paintBrand() {
  const b = $("brand");
  b.innerHTML = EMP.logo ? `<img src="${EMP.logo}" alt=""><b style="font-size:14px;color:var(--mute)">Staging virtual</b>` : `<b>${(EMP.nombre || "Staging virtual").replace(/</g, "&lt;")}</b>`;
  $("logoBox").innerHTML = EMP.logo ? `<img src="${EMP.logo}" alt="Logo">` : "Sin logo";
  $("logoDel").hidden = !EMP.logo;
}
async function loadEmpresa() {
  try { EMP = await (await fetch("/api/config")).json(); } catch { EMP = {}; }
  for (const [k, id] of Object.entries(EMP_FIELDS)) $(id).value = EMP[k] || "";
  paintBrand();
}
$("eSave").onclick = async () => {
  const m = $("eMsg"); m.className = "msg"; m.textContent = "Guardando…";
  const config = { logo: EMP.logo || "" };
  for (const [k, id] of Object.entries(EMP_FIELDS)) config[k] = $(id).value.trim();
  if (config.maps && !/^https:\/\//.test(config.maps)) { m.className = "msg err"; m.textContent = "El enlace de Google Maps debe empezar por https://"; return; }
  try { const d = await api("/api/config", { method: "POST", body: JSON.stringify({ config }) }); EMP = d.config; paintBrand(); m.textContent = "Guardado. Las páginas públicas lo mostrarán en menos de un minuto."; }
  catch (e) { m.className = "msg err"; m.textContent = "No se pudo guardar: " + e.message; }
};
$("logoPick").onclick = () => $("logoFile").click();
$("logoFile").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  const m = $("eMsg"); m.className = "msg"; m.innerHTML = '<span class="spin"></span>Subiendo logo…';
  try {
    let data, mime = f.type;
    if (mime === "image/svg+xml") data = btoa(unescape(encodeURIComponent(await f.text())));
    else {
      // Reduce a 600 px de ancho máximo y guarda en PNG para conservar la transparencia
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(f); });
      const s = Math.min(1, 600 / img.width);
      const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      data = c.toDataURL("image/png").split(",")[1]; mime = "image/png";
    }
    const d = await api("/api/config", { method: "POST", body: JSON.stringify({ action: "logo", data, mime }) });
    EMP.logo = d.url; paintBrand();
    $("eSave").click();
  } catch (err) { m.className = "msg err"; m.textContent = "No se pudo subir el logo: " + err.message; }
};
$("logoDel").onclick = () => { EMP.logo = ""; paintBrand(); $("eSave").click(); };
$("mapsTest").onclick = (e) => {
  e.preventDefault();
  const u = empMaps({ maps: $("eMaps").value.trim(), direccion: $("eDireccion").value.trim() });
  if (u) window.open(u, "_blank", "noopener"); else { $("eMsg").className = "msg err"; $("eMsg").textContent = "Escribe primero la dirección o el enlace de Maps."; }
};
loadEmpresa();

// ---------- Utilidades de vídeo ----------
const W = 1280, H = 720;
const loadImg = (src, cors) => new Promise((ok) => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

function drawCover(ctx, img, zoom = 1, panX = 0, panY = 0, alpha = 1) {
  const r = Math.max(W / img.width, H / img.height) * zoom;
  const w = img.width * r, h = img.height * r;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, (W - w) / 2 + panX * (w - W) / 2, (H - h) / 2 + panY * (h - H) / 2, w, h);
  ctx.globalAlpha = 1;
}
function label(ctx, text, x, y, size = 30, align = "left", color = "#fff", bold = true) {
  ctx.font = `${bold ? "600 " : ""}${size}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function pill(ctx, text, x, y) {
  ctx.font = "600 26px system-ui, -apple-system, Segoe UI, sans-serif";
  const w = ctx.measureText(text).width + 32;
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.beginPath(); ctx.roundRect(x, y - 34, w, 48, 10); ctx.fill();
  label(ctx, text, x + 16, y, 26);
}
function pickMime() {
  for (const m of ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"]) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
  return "";
}
// Graba el lienzo mientras draw(t) pinta cada fotograma; total en segundos
function recordCanvas(canvas, total, draw, onProgress) {
  return new Promise((ok, ko) => {
    const mime = pickMime();
    if (!mime) return ko(new Error("Este navegador no puede grabar vídeo. Usa Chrome o Edge actualizados."));
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => ok(new Blob(chunks, { type: mime.split(";")[0] }));
    rec.onerror = (e) => ko(e.error || new Error("Error al grabar"));
    const t0 = performance.now();
    rec.start(500);
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= total) { draw(total); setTimeout(() => rec.stop(), 150); return; }
      draw(t); onProgress?.(t / total);
      requestAnimationFrame(tick);
    };
    tick();
  });
}
const ext = (blob) => (blob.type.includes("mp4") ? "mp4" : "webm");

// ---------- Vídeo A: recorrido gratis ----------
function refreshVideoUI() {
  const done = Object.keys(STYLES).filter((k) => photos.some((p) => results[k]?.[p.id]?.src));
  const sel = $("vaStyle"), prev = sel.value;
  sel.innerHTML = done.map((k) => `<option value="${k}">${STYLES[k]}</option>`).join("");
  if (done.includes(prev)) sel.value = prev; else if (done.includes(style)) sel.value = style;
  $("vaGo").disabled = !done.length || vaBusy;
  if (!vaBusy && !videoA && !$("vaMsg").classList.contains("err")) $("vaMsg").textContent = done.length ? "Mantén esta pestaña abierta mientras se graba." : "Primero amuebla el piso en al menos un estilo.";
  renderClipsAdm();
  $("pubVideoA").disabled = !videoA; $("pubVideoAInfo").textContent = videoA ? `(${STYLES[videoA.style]})` : "(aún no creado)";
  const nClips = Object.values(clips).filter((c) => c.url).length;
  $("pubClips").disabled = !nClips; $("pubClipsInfo").textContent = nClips ? `(${nClips})` : "(ninguno)";
  const tabV = document.querySelector('#tabs a[data-tab="video"]');
  tabV.innerHTML = "3. Vídeo" + (videoA || nClips ? ` <span class="n">${(videoA ? 1 : 0) + nClips}</span>` : "");
}
window.refreshVideoUI = refreshVideoUI;

$("vaGo").onclick = async () => {
  const st = $("vaStyle").value, secs = +$("vaSecs").value, withBefore = $("vaBefore").value === "1";
  const list = photos.filter((p) => results[st]?.[p.id]?.src);
  if (!list.length) return;
  vaBusy = true; $("vaGo").disabled = true; $("vaActs").hidden = true;
  const m = $("vaMsg"); m.className = "msg"; m.innerHTML = '<span class="spin"></span>Preparando…';
  try {
    const rooms = [];
    for (const p of list) rooms.push({ name: roomLabel(p), before: await loadImg(p.src), after: await loadImg(results[st][p.id].src) });
    const logo = EMP.logo ? await loadImg(EMP.logo, true) : null;
    const titulo = $("pubTitulo").value.trim() || ($("adText").value.split("\n").find((l) => l.trim()) || "").trim() || `Piso en ${$("ciudad").value || "venta"}`;
    const datos = [$("ciudad").value, $("metros").value && $("metros").value + " m²", $("habitaciones").value && $("habitaciones").value + " hab.", $("banos").value && $("banos").value + " baños", $("precio").value].filter(Boolean).join(" · ");
    const contacto = [$("pubTel").value || EMP.telefono, $("pubEmail").value || EMP.email].filter(Boolean).join("   ·   ");
    const nombre = $("pubNombre").value || EMP.nombre || "";
    const INTRO = 2.5, OUTRO = 3, FADE = 0.5;
    const total = INTRO + rooms.length * secs + OUTRO;
    const canvas = $("vaCanvas"), ctx = canvas.getContext("2d");
    canvas.hidden = false; $("vaVideo").hidden = true;

    const card = (alpha, lines) => {
      ctx.fillStyle = "#1f1d1a"; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = alpha;
      let y = H / 2 - 40;
      if (logo) { const s = Math.min(360 / logo.width, 130 / logo.height); const w = logo.width * s, h = logo.height * s; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2 - 20, y - h - 50, w + 40, h + 30, 14); ctx.fill(); ctx.drawImage(logo, W / 2 - w / 2, y - h - 35, w, h); }
      for (const [t, size, color] of lines) { label(ctx, t, W / 2, y, size, "center", color); y += size + 22; }
      ctx.globalAlpha = 1;
    };
    const draw = (t) => {
      if (t < INTRO) { card(Math.min(1, t / 0.6), [[titulo.slice(0, 60), 46, "#fff"], [datos, 28, "#cfe3db"]]); return; }
      const tr = t - INTRO;
      if (tr < rooms.length * secs) {
        const i = Math.floor(tr / secs), lt = tr - i * secs, r = rooms[i], k = lt / secs;
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
        const zoom = 1 + 0.12 * k, pan = (i % 2 ? -1 : 1) * 0.6 * k;
        const wipeStart = 0.9, wipeEnd = 1.8;
        if (withBefore && r.before && lt < wipeEnd) {
          drawCover(ctx, r.before, zoom, pan);
          const x = lt < wipeStart ? 0 : (lt - wipeStart) / (wipeEnd - wipeStart);
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * x, H); ctx.clip(); drawCover(ctx, r.after, zoom, pan); ctx.restore();
          if (x > 0 && x < 1) { ctx.fillStyle = "#fff"; ctx.fillRect(W * x - 2, 0, 4, H); }
          pill(ctx, lt < wipeStart ? `${r.name} · antes` : r.name, 40, H - 40);
        } else {
          drawCover(ctx, r.after, zoom, pan);
          pill(ctx, r.name, 40, H - 40);
        }
        const fade = Math.min(1, lt / FADE, (secs - lt) / FADE);
        if (fade < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - fade})`; ctx.fillRect(0, 0, W, H); }
        if (logo) { const s = Math.min(170 / logo.width, 60 / logo.height); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.roundRect(W - logo.width * s - 46, 24, logo.width * s + 22, logo.height * s + 18, 10); ctx.fill(); ctx.drawImage(logo, W - logo.width * s - 35, 33, logo.width * s, logo.height * s); }
        label(ctx, "Recreación virtual", W - 30, H - 28, 18, "right", "rgba(255,255,255,.85)", false);
        return;
      }
      const to = t - INTRO - rooms.length * secs;
      card(Math.min(1, to / 0.6), [[nombre || "Más información", 44, "#fff"], [contacto, 28, "#cfe3db"], ["Imágenes amuebladas mediante recreación virtual", 20, "#9c958b"]]);
    };
    const blob = await recordCanvas(canvas, total, draw, (p) => { m.innerHTML = `<span class="spin"></span>Grabando vídeo… ${Math.round(p * 100)}%`; });
    if (videoA?.url) URL.revokeObjectURL(videoA.url);
    videoA = { blob, url: URL.createObjectURL(blob), style: st, uploadedUrl: "" };
    canvas.hidden = true; $("vaVideo").src = videoA.url; $("vaVideo").hidden = false; $("vaActs").hidden = false;
    m.textContent = `Vídeo listo (${Math.round(total)} s, ${(blob.size / 1048576).toFixed(1)} MB). Al publicar el piso se incluirá en su página.`;
  } catch (e) {
    m.className = "msg err"; m.textContent = "No se pudo crear el vídeo: " + e.message;
  } finally { vaBusy = false; refreshVideoUI(); }
};
$("vaDl").onclick = () => { const a = document.createElement("a"); a.href = videoA.url; a.download = `recorrido-${videoA.style}.${ext(videoA.blob)}`; document.body.append(a); a.click(); a.remove(); };

// ---------- Vídeo B: clips con IA ----------
function jpegB64(src, max = 1600) {
  return new Promise((ok, ko) => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", 0.88).split(",")[1]); }; img.onerror = ko; img.src = src; });
}

function renderClipsAdm() {
  const box = $("clipsAdm");
  const st = $("vaStyle").value || style;
  const list = photos.filter((p) => Object.keys(STYLES).some((k) => results[k]?.[p.id]?.src));
  if (!list.length) { box.innerHTML = '<span class="msg">Primero amuebla el piso en al menos un estilo.</span>'; $("clipsActs").hidden = true; return; }
  box.innerHTML = "";
  for (const p of list) {
    const c = clips[p.id];
    const useStyle = results[st]?.[p.id]?.src ? st : Object.keys(STYLES).find((k) => results[k]?.[p.id]?.src);
    const d = document.createElement("div"); d.className = "c";
    d.innerHTML = (c?.url ? `<video src="${c.url}" controls playsinline preload="metadata"></video>` : `<img src="${results[useStyle][p.id].src}" alt="">`)
      + `<div class="b"><span>${roomLabel(p)}${c?.style ? ` · ${STYLES[c.style]}` : ` · ${STYLES[useStyle]}`}</span><span></span></div>`
      + (c?.status === "error" ? `<div class="msg err" style="padding:0 10px 8px">${c.error.replace(/</g, "&lt;")}</div>` : "");
    const btn = document.createElement("button");
    btn.textContent = c?.status === "loading" ? "Generando…" : c?.url ? "Repetir (0,56 $)" : "Generar clip (0,56 $)";
    btn.disabled = c?.status === "loading";
    btn.onclick = () => genClip(p, useStyle);
    d.querySelector(".b span:last-child").append(btn);
    if (c?.status === "loading") d.querySelector(".b span:first-child").insertAdjacentHTML("afterbegin", '<span class="spin"></span>');
    box.append(d);
  }
  const ready = Object.values(clips).filter((c) => c.url).length;
  $("clipsActs").hidden = ready < 2;
}

async function genClip(p, st) {
  pisoId ??= newId();
  clips[p.id] = { status: "loading", style: st };
  refreshVideoUI();
  try {
    const d = await api("/api/video", { method: "POST", body: JSON.stringify({ image: await jpegB64(results[st][p.id].src), room: p.room, pisoId }) });
    clips[p.id] = { status: "ok", url: d.url, style: st };
  } catch (e) {
    clips[p.id] = { status: "error", error: e.message, style: st };
  }
  refreshVideoUI();
}

// Une los clips en un solo vídeo (sin sonido) grabando un lienzo
$("clipsJoin").onclick = async () => {
  const list = photos.filter((p) => clips[p.id]?.url);
  const m = $("clipsMsg"); m.className = "msg";
  $("clipsJoin").disabled = true;
  try {
    const vids = [];
    for (const p of list) {
      const v = document.createElement("video"); v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.src = clips[p.id].url;
      await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = () => ko(new Error("No se pudo cargar un clip")); });
      vids.push({ v, name: roomLabel(p) });
    }
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const starts = []; let acc = 0;
    for (const x of vids) { starts.push(acc); acc += x.v.duration || 8; }
    let cur = -1;
    const blob = await recordCanvas(canvas, acc, (t) => {
      let i = starts.findLastIndex((s) => s <= t); if (i < 0) i = 0;
      if (i !== cur) { if (cur >= 0) vids[cur].v.pause(); cur = i; vids[i].v.currentTime = 0; vids[i].v.play().catch(() => {}); }
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      drawCover(ctx, vids[i].v);
      pill(ctx, vids[i].name, 40, H - 40);
      label(ctx, "Recreación virtual", W - 30, H - 28, 18, "right", "rgba(255,255,255,.85)", false);
    }, (p) => { m.innerHTML = `<span class="spin"></span>Uniendo clips… ${Math.round(p * 100)}%`; });
    vids.forEach((x) => x.v.pause());
    const url = URL.createObjectURL(blob);
    $("clipsVideo").src = url; $("clipsVideo").hidden = false;
    m.innerHTML = `Listo. <a href="${url}" download="recorrido-ia.${ext(blob)}">Descargar vídeo unido</a>`;
  } catch (e) {
    m.className = "msg err"; m.textContent = "No se pudieron unir: " + e.message + ". Puedes descargar cada clip por separado.";
  } finally { $("clipsJoin").disabled = false; }
};

// ---------- Para publicar ----------
async function videoForPublish() {
  if (!videoA || !$("pubVideoA").checked) return "";
  if (videoA.uploadedUrl) return videoA.uploadedUrl;
  const { upload } = await import("/vendor/blob-client.js");
  const r = await upload(`pisos/${pisoId}/recorrido.${ext(videoA.blob)}`, videoA.blob, {
    access: "public", handleUploadUrl: "/api/blob-token", headers: { "x-admin-password": PW }, contentType: videoA.blob.type,
  });
  videoA.uploadedUrl = r.url;
  return r.url;
}
function clipsForPublish() {
  if (!$("pubClips").checked) return [];
  return photos.filter((p) => clips[p.id]?.url).map((p) => ({ nombre: roomLabel(p), url: clips[p.id].url }));
}
