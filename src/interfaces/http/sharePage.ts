// src/interfaces/http/sharePage.ts
import type { Diagram } from '../../domain/Diagram';

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

/**
 * HTML for /s/<slug>: social crawlers read the Open Graph tags,
 * browsers are forwarded straight to the editor.
 */
export function renderSharePage(diagram: Diagram, origin: string, editorPath: string): string {
  const title = escapeHtml(diagram.title);
  const pageUrl = `${origin}/s/${diagram.slug}`;
  const image = diagram.ogKey
    ? `${origin}/i/${diagram.slug}.og.png`
    : diagram.pngKey
      ? `${origin}/i/${diagram.slug}.png`
      : null;
  const target = escapeHtml(editorPath);
  const imageTags = image
    ? [
        `<meta property="og:image" content="${escapeHtml(image)}">`,
        ...(diagram.ogKey
          ? ['<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">']
          : []),
        `<meta name="twitter:image" content="${escapeHtml(image)}">`
      ].join('\n    ')
    : '';

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8">
    <title>${title} · Mermaid Live Editor</title>
    <meta name="description" content="${title} — sơ đồ tạo bằng Mermaid Live Editor">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Mermaid Live Editor">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="Sơ đồ tạo bằng Mermaid Live Editor">
    <meta property="og:url" content="${escapeHtml(pageUrl)}">
    ${imageTags}
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
    <meta http-equiv="refresh" content="0;url=${target}">
    <link rel="canonical" href="${escapeHtml(pageUrl)}">
  </head>
  <body>
    <p><a href="${target}">${title}</a></p>
    <script>location.replace(${JSON.stringify(editorPath).replace(/</g, "\\u003c")});</script>
  </body>
</html>`;
}
