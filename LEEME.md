# App de staging virtual (paso 1)

Web sencilla: subes la foto de una habitación vacía, eliges estilo y ves el antes/después.
La IA de imagen es Gemini (Google). La clave va guardada en Vercel, no en la página.

## Archivos
- `index.html`: la página.
- `api/stage.js`: llama a Gemini con la foto y el estilo.
- `package.json`: configuración mínima.

## Publicarla (unos 15 minutos)
1. **Clave de Gemini:** entra en https://aistudio.google.com/apikey, pulsa "Create API key" y cópiala.
   Para generar imágenes hay que activar la facturación (pago por uso, céntimos por imagen).
2. **GitHub:** crea una cuenta en https://github.com, pulsa "New repository" (privado, nombre `app-staging`),
   luego "uploading an existing file" y arrastra los 3 elementos: `index.html`, `package.json` y la carpeta `api`.
3. **Vercel:** entra en https://vercel.com con tu cuenta de GitHub, "Add New → Project", elige `app-staging`.
   En "Environment Variables" añade `GEMINI_API_KEY` con tu clave. Pulsa "Deploy".
4. Abre la dirección que te da Vercel (algo como `app-staging.vercel.app`) y prueba.

## Opcional
- Variable `GEMINI_MODEL` para cambiar de modelo (por defecto `gemini-2.5-flash-image`;
  alternativa más nueva: `gemini-3.1-flash-image`).

## Piso completo (paso 2)
- Sube varias fotos, asigna a cada una su estancia y pulsa "Amueblar piso": se generan una a una en el estilo elegido.
- Cambia de estilo y vuelve a pulsar para tener otra versión. "Repetir" rehace solo una foto.
- "Redactar anuncio" usa `api/listing.js` con la misma clave (`GEMINI_API_KEY`). Modelo de texto: variable `GEMINI_TEXT_MODEL` (por defecto `gemini-2.5-flash`).

## Inmobiliaria + comprador (paso 3)
- La parte privada (`/`) pide contraseña: variable `ADMIN_PASSWORD` en Vercel.
- "Publicar piso" guarda las fotos en Vercel Blob (Storage → Blob, crea la variable `BLOB_READ_WRITE_TOKEN`) y da un enlace público `/p/<id>`.
- La página pública (`piso.html`) solo muestra lo ya generado: no llama a Gemini, así que las visitas no gastan saldo.
- "Pisos publicados" permite copiar el enlace o despublicar (borra la página y sus imágenes).

## Logo, legal y vídeos (paso 4)
- Menú por pestañas: Fotos y estilos · Anuncio · Vídeo · Publicar · Mis pisos · Mi empresa.
- **Mi empresa** (`api/config.js`): logo, nombre, teléfono, email, dirección o enlace de Google Maps (al pulsar el logo en las páginas públicas) y datos legales. Se guarda en Blob (`config/empresa.json`).
- **Legal** (`legal.html`, rutas `/legal/aviso`, `/legal/privacidad`, `/legal/cookies`): textos de ejemplo que se rellenan con los datos de Mi empresa; lo vacío sale como [pendiente]. Banner de cookies en `js/public.js` (hoy solo almacenamiento técnico; si se añade analítica, cargarla en `window.onCookieConsent`). Revisar con un profesional.
- **Vídeo recorrido gratis**: se graba en el navegador (canvas + MediaRecorder) y al publicar se sube directo a Blob (`api/blob-token.js`, `vendor/blob-client.js`).
- **Clips con IA** (`api/video.js`): Gemini Omni Flash (`GEMINI_VIDEO_MODEL`, por defecto `gemini-omni-1.1-flash`; Veo 3.1 se retiró en octubre de 2026). ~0,56 $ por clip de 8 s a 720p.
