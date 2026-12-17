# Buscathor

Buscador de videos estilo Google, con botón de **guardar** en cada resultado.

- Busca en toda la web con Google Programmable Search (API Custom Search).
- Guarda enlaces en tu navegador (localStorage); filtra, exporta a JSON o vacía la lista.
- Reproduce YouTube con el reproductor embebido oficial y archivos de video directos con `<video>`.
- **Descarga** solo cuando el resultado es un archivo de video directo (.mp4, .webm…) y no es de YouTube, Facebook, Instagram, TikTok, etc.

## Probar

Abre `index.html` en el navegador. Sin claves funciona en **modo demo**.

## Búsqueda real

1. Crea un buscador en https://programmablesearchengine.google.com/ con "Buscar en toda la web".
2. Copia su ID (`cx`).
3. Crea una API key de *Custom Search API* en Google Cloud (100 consultas gratis al día).
4. En la página, pulsa ⚙ Configuración y pega ambos valores. Quedan solo en tu navegador.

> Para publicar en GitHub Pages sin que cada persona ponga su propia clave, restringe la key por dominio (HTTP referrer) o usa un pequeño servidor intermedio.

## Publicar en GitHub Pages

Sube estos archivos a un repositorio → Settings → Pages → Deploy from branch → `main` / root.

## Nota legal

Respeta los términos de cada sitio y los derechos de autor. Buscathor no incluye descarga de videos de plataformas de streaming.
