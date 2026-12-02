// Génère les icônes PNG de l'application à partir du logo vectoriel (via Chromium/Playwright).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const svg = (size, tray) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2028"/><stop offset="1" stop-color="#0d0f13"/></linearGradient>
    <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d3dbff"/><stop offset="1" stop-color="#6d86ff"/></linearGradient>
  </defs>
  ${tray ? '' : '<rect x="2" y="2" width="60" height="60" rx="15" fill="url(#bg)" stroke="#343a46" stroke-width="1.5"/>'}
  <g transform="${tray ? 'translate(-6.5 -6.5) scale(1.22)' : ''}">
  <path d="M24.5 18.5c1.2-.9 2.9-.6 3.7.7l3 4.9c.7 1.1.5 2.6-.5 3.5l-2.2 2c1.4 3.1 3.8 5.6 6.9 6.9l2-2.2c.9-1 2.4-1.2 3.5-.5l4.9 3c1.3.8 1.6 2.5.7 3.7l-2.1 2.8c-1.2 1.6-3.3 2.3-5.2 1.7-9.2-2.9-16.2-9.9-19.1-19.1-.6-1.9.1-4 1.7-5.2z" fill="url(#lg)"/>
  </g>
</svg>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const out = [
    ['build/icon.png', 512, false],
    ['resources/icon.png', 256, false],
    ['resources/tray.png', 32, true],
  ];
  for (const [file, size, tray] of out) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(size, tray)}</body></html>`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.locator('svg').screenshot({ path: file, omitBackground: true });
    console.log('icône', file);
  }
  await browser.close();
})();

// ───── Fichier .ico multi-résolution (BMP 32 bits jusqu'à 128 px, PNG pour 256 px) ─────
async function makeIco() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const images = [];
  for (const size of sizes) {
    const data = await page.evaluate(
      async ({ markup, size }) => {
        const img = new Image();
        img.src = 'data:image/svg+xml;base64,' + btoa(markup);
        await img.decode();
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const rgba = Array.from(ctx.getImageData(0, 0, size, size).data);
        const png = c.toDataURL('image/png').split(',')[1];
        return { rgba, png };
      },
      { markup: svg(size, false), size },
    );
    if (size >= 256) {
      images.push({ size, buf: Buffer.from(data.png, 'base64') });
    } else {
      const header = Buffer.alloc(40);
      header.writeUInt32LE(40, 0);
      header.writeInt32LE(size, 4);
      header.writeInt32LE(size * 2, 8);
      header.writeUInt16LE(1, 12);
      header.writeUInt16LE(32, 14);
      const pixels = Buffer.alloc(size * size * 4);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const s = ((size - 1 - y) * size + x) * 4; // lignes de bas en haut
          const d = (y * size + x) * 4;
          pixels[d] = data.rgba[s + 2];
          pixels[d + 1] = data.rgba[s + 1];
          pixels[d + 2] = data.rgba[s];
          pixels[d + 3] = data.rgba[s + 3];
        }
      }
      const maskRow = Math.ceil(size / 32) * 4;
      const mask = Buffer.alloc(maskRow * size);
      images.push({ size, buf: Buffer.concat([header, pixels, mask]) });
    }
  }
  await browser.close();
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach((im, i) => {
    const o = i * 16;
    dir[o] = im.size >= 256 ? 0 : im.size;
    dir[o + 1] = im.size >= 256 ? 0 : im.size;
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(im.buf.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += im.buf.length;
  });
  fs.writeFileSync('build/icon.ico', Buffer.concat([head, dir, ...images.map((i) => i.buf)]));
  console.log('icône build/icon.ico');
}
setTimeout(() => makeIco().catch((e) => (console.error(e), process.exit(1))), 0);
