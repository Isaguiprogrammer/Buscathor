# Buscathor

Buscador de videos estilo Google, con botón de **guardar** en cada resultado.

- Busca videos con resultados de Google a través de Serper (serper.dev).
- Guarda enlaces en tu navegador (localStorage); filtra, exporta a JSON o vacía la lista.
- Reproduce YouTube con el reproductor embebido oficial y archivos de video directos con `<video>`.
- **Descarga** solo cuando el resultado es un archivo de video directo (.mp4, .webm…) y no es de YouTube, Facebook, Instagram, TikTok, etc.

## Probar

Abre `index.html` en el navegador. Sin claves funciona en **modo demo**.

## Búsqueda real

1. Crea una cuenta en https://serper.dev y copia tu API key.
2. En la página, pulsa ⚙ Configuración y pégala. Queda solo en tu navegador (localStorage).
3. **Nunca** escribas la key dentro del código ni la subas a GitHub.

> Si publicas Buscathor para otras personas, pon un pequeño servidor intermedio (por ejemplo Cloudflare Workers) que guarde la clave.

## Publicar en GitHub Pages

Sube estos archivos a un repositorio → Settings → Pages → Deploy from branch → `main` / root.

## Nota legal

Respeta los términos de cada sitio y los derechos de autor. Buscathor no incluye descarga de videos de plataformas de streaming.
