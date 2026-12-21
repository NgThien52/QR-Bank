import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SOURCE_LOGO = path.join(ROOT, 'logo.png');
const PUBLIC_DIR = path.join(ROOT, 'public');
const ANDROID_RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');

if (!fs.existsSync(SOURCE_LOGO)) {
  console.error('logo.png not found in project root!');
  process.exit(1);
}

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

// Trim outer white padding tightly down to the 4 yellow corners
const trimmedBuf = await sharp(SOURCE_LOGO)
  .trim({ background: '#ffffff', threshold: 25 })
  .png()
  .toBuffer();

const tMeta = await sharp(trimmedBuf).metadata();
console.log(`Source trimmed graphic: ${tMeta.width}x${tMeta.height}`);

// 1. High-res 1024x1024 public/logo.png using Lanczos3 + subtle sharpen
const webGraphicSize = Math.round(1024 * 0.84);
const webOffset = Math.round((1024 - webGraphicSize) / 2);
const webGraphic = await sharp(trimmedBuf)
  .resize(webGraphicSize, webGraphicSize, {
    fit: 'contain',
    kernel: sharp.kernel.lanczos3,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  })
  .sharpen({ sigma: 0.6 })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 1024,
    height: 1024,
    channels: 4,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  },
})
  .composite([{ input: webGraphic, left: webOffset, top: webOffset }])
  .png()
  .toFile(path.join(PUBLIC_DIR, 'logo.png'));

console.log('Generated crisp 1024x1024 public/logo.png (Lanczos3)');

// 2. High-res Android mipmap-* icons (exact density sizes: 108..432px, Lanczos3, 70% graphic)
if (fs.existsSync(ANDROID_RES)) {
  const densities = [
    { dir: 'mipmap-mdpi', size: 108 },
    { dir: 'mipmap-hdpi', size: 162 },
    { dir: 'mipmap-xhdpi', size: 216 },
    { dir: 'mipmap-xxhdpi', size: 324 },
    { dir: 'mipmap-xxxhdpi', size: 432 },
  ];

  async function renderIcon(totalSize, outPath, opts = { transparentBg: false, circular: false }) {
    const innerSize = Math.max(1, Math.round(totalSize * 0.7));
    const offset = Math.round((totalSize - innerSize) / 2);

    const graphic = await sharp(trimmedBuf)
      .resize(innerSize, innerSize, {
        fit: 'contain',
        kernel: sharp.kernel.lanczos3,
        background: { r: 255, g: 255, b: 255, alpha: opts.transparentBg ? 0 : 1 },
      })
      .sharpen({ sigma: 0.6 })
      .png()
      .toBuffer();

    let pipeline = sharp({
      create: {
        width: totalSize,
        height: totalSize,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: opts.transparentBg ? 0 : 1 },
      },
    }).composite([{ input: graphic, left: offset, top: offset }]);

    if (opts.circular) {
      const circleMask = Buffer.from(
        `<svg width="${totalSize}" height="${totalSize}"><circle cx="${
          totalSize / 2
        }" cy="${totalSize / 2}" r="${totalSize / 2}" fill="white"/></svg>`
      );
      pipeline = sharp(await pipeline.png().toBuffer()).composite([
        { input: circleMask, blend: 'dest-in' },
      ]);
    }

    await pipeline.png().toFile(outPath);
  }

  for (const d of densities) {
    const dirPath = path.join(ANDROID_RES, d.dir);
    fs.mkdirSync(dirPath, { recursive: true });
    await renderIcon(d.size, path.join(dirPath, 'ic_launcher.png'), {
      transparentBg: false,
      circular: false,
    });
    await renderIcon(d.size, path.join(dirPath, 'ic_launcher_round.png'), {
      transparentBg: false,
      circular: true,
    });
    await renderIcon(d.size, path.join(dirPath, 'ic_launcher_foreground.png'), {
      transparentBg: true,
      circular: false,
    });
    await sharp({
      create: {
        width: d.size,
        height: d.size,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .png()
      .toFile(path.join(dirPath, 'ic_launcher_background.png'));
    console.log(`Generated crisp ${d.dir} (${d.size}px, Lanczos3)`);
  }

  // Ensure adaptive icon background color is #FFFFFF
  const valuesDir = path.join(ANDROID_RES, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FFFFFF</color>
</resources>
`,
    'utf8'
  );
}
