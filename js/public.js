// Cabecera (logo + menú), pie legal y banner de cookies para las páginas públicas.
window.EMPRESA = {};
const escH = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function mapsUrl(c) {
  if (c.maps) return c.maps;
  if (c.direccion) return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(c.direccion);
  return "";
}

async function loadEmpresa() {
  try { const r = await fetch("/api/config"); if (r.ok) window.EMPRESA = await r.json(); } catch {}
  return window.EMPRESA;
}

// menu: [{href:"#fotos", label:"Fotos"}, ...]
function renderHeader(menu = []) {
  const c = window.EMPRESA || {};
  const url = mapsUrl(c);
  const brand = c.logo ? `<img src="${escH(c.logo)}" alt="${escH(c.nombre || "Logo")}">` : `<span class="brand-name">${escH(c.nombre || "Inmobiliaria")}</span>`;
  const h = document.createElement("header");
  h.className = "site";
  h.innerHTML = `<div class="wrap">
      ${url ? `<a class="brand" href="${escH(url)}" target="_blank" rel="noopener" title="Ver oficina en Google Maps">${brand}</a>` : `<a class="brand" href="#">${brand}</a>`}
      <nav>${menu.map((m) => `<a href="${escH(m.href)}">${escH(m.label)}</a>`).join("")}</nav>
    </div>`;
  document.body.prepend(h);
}

function renderFooter() {
  const c = window.EMPRESA || {};
  const f = document.createElement("footer");
  f.className = "site";
  f.innerHTML = `<div class="wrap">
      <span>© ${new Date().getFullYear()} ${escH(c.nombre || c.titular || "Inmobiliaria")}</span>
      <nav><a href="/legal/aviso">Aviso legal</a><a href="/legal/privacidad">Privacidad</a><a href="/legal/cookies">Cookies</a><a href="#" id="cookieCfg">Configurar cookies</a></nav>
    </div>`;
  document.body.append(f);
  f.querySelector("#cookieCfg").onclick = (e) => { e.preventDefault(); cookieBanner(true); };
}

// Consentimiento de cookies. Hoy solo hay almacenamiento técnico (no requiere consentimiento).
// Si en el futuro se añade analítica, cárgala dentro de window.onCookieConsent cuando consent.analitica sea true.
function cookieBanner(force = false) {
  const saved = JSON.parse(localStorage.getItem("cookieConsent") || "null");
  if (saved && !force) { window.onCookieConsent?.(saved); return; }
  document.getElementById("cookieBanner")?.remove();
  const b = document.createElement("div");
  b.id = "cookieBanner";
  b.innerHTML = `<p>Usamos solo almacenamiento técnico necesario para que la web funcione. Si en el futuro usamos cookies de análisis, solo se activarán si las aceptas. Más información en la <a href="/legal/cookies">política de cookies</a>.</p>
    <div><button data-v="0" class="sec">Rechazar opcionales</button><button data-v="1">Aceptar</button></div>`;
  document.body.append(b);
  b.querySelectorAll("button").forEach((x) => x.onclick = () => {
    const consent = { analitica: x.dataset.v === "1", fecha: new Date().toISOString() };
    localStorage.setItem("cookieConsent", JSON.stringify(consent));
    b.remove();
    window.onCookieConsent?.(consent);
  });
}
