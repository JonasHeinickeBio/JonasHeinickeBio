// Renders public/og.png (1200x630 social preview) with the literature map from the built home
// page. Run `npm run build` and then `npm run og` when the name, headline or map changes; the
// PNG is committed so builds do not depend on system fonts.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const map = readFileSync(path('../dist/index.html'), 'utf8').match(/<svg[^>]*viewBox="0 0 660 580"[^>]*>([\s\S]*?)<\/svg>/);
if (!map) throw new Error('No literature map in dist/index.html. Run `npm run build` first.');

// Astro's scoping attributes have no value, which XML does not allow.
const mapMarkup = map[1].replace(/ data-astro-cid-\w+/g, '');

const colors = { biology: '#1f5fd0', symptom: '#c2571a', condition: '#0f8a6c' };
const groupStyles = Object.entries(colors).map(([group, fill]) => `[data-group="${group}"] .dot { fill: ${fill} }`);
const font = 'font-family="IBM Plex Sans, Noto Sans, DejaVu Sans, sans-serif"';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <style>
    line { stroke: #14191b; stroke-opacity: 0.14 }
    .hit { fill: none }
    .dot { fill: #f7f9f9; stroke: #617074; stroke-width: 2 }
    ${groupStyles.join('\n    ')}
    [data-group]:not([data-group="treatment"]) .dot { stroke: #f7f9f9 }
    #map text { display: none }
  </style>
  <rect width="1200" height="630" fill="#f7f9f9"/>
  <svg id="map" x="560" y="40" width="626" height="550" viewBox="0 0 660 580">${mapMarkup}</svg>
  <g ${font} fill="#14191b">
    <text x="72" y="112" font-size="30" font-weight="500">Jonas Heinicke</text>
    <text x="72" y="268" font-size="68" font-weight="500" letter-spacing="-1.5">I map what</text>
    <text x="72" y="344" font-size="68" font-weight="500" letter-spacing="-1.5">is known</text>
    <text x="72" y="420" font-size="68" font-weight="500" letter-spacing="-1.5">about ME/CFS</text>
    <text x="72" y="520" font-size="26" fill="#465155">PhD researcher in computational biology</text>
    <text x="72" y="556" font-size="26" fill="#465155">Helmholtz Centre for Infection Research</text>
  </g>
</svg>`;

const out = path('../public/og.png');
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log(`wrote ${out}`);
