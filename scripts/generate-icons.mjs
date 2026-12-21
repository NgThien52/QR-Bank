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

// 1. Web UI icon (256x256, centered with subtle padding on white background)
await sharp(SOURCE_LOGO)
  .resize(220, 220, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
  .extend({
    top: 18,
    bottom: 18,
    left: 18,
    right: 18,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  })
  .png()
  .toFile(path.join(PUBLIC_DIR, 'logo.png'));

console.log('Generated public/logo.png');

// 2. Android mipmap-* icons with 66% safe zone centered on #FFFFFF
if (fs.existsSync(ANDROID_RES)) {
  const densities = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
  ];

  async function renderSafeIcon(totalSize, outPath, circular = false) {
    const innerSize = Math.max(1, Math.round(totalSize * 0.66));
    const logoBuf = await sharp(SOURCE_LOGO)
      .resize(innerSize, innerSize, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .png()
      .toBuffer();

    const offset = Math.round((totalSize - innerSize) / 2);
    let pipeline = sharp({
      create: {
        width: totalSize,
        height: totalSize,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    }).composite([{ input: logoBuf, left: offset, top: offset }]);

    if (circular) {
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
    await renderSafeIcon(d.size, path.join(dirPath, 'ic_launcher.png'), false);
    await renderSafeIcon(d.size, path.join(dirPath, 'ic_launcher_round.png'), true);
    await renderSafeIcon(d.fgSize, path.join(dirPath, 'ic_launcher_foreground.png'), false);
    console.log(`Generated ${d.dir} icons (${d.size}px / fg ${d.fgSize}px)`);
  }

  // Set adaptive icon background to pure white #FFFFFF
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
  console.log('Updated values/ic_launcher_background.xml to #FFFFFF');
}
