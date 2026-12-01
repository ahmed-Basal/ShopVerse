import { chromium } from '../../frontend/node_modules/playwright/index.mjs';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const assetsDir = path.resolve('docs', 'assets');
const svg = fs.readFileSync(path.join(assetsDir, 'shopverse-logo.svg'), 'utf8');
const tmpDir = path.join(assetsDir, '_frames');
fs.mkdirSync(tmpDir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 460, height: 110 } });
  const totalFrames = 32;

  for (let i = 0; i < totalFrames; i++) {
    const t = (i / totalFrames) * Math.PI * 2;
    const dy = (Math.sin(t) * -3).toFixed(2);
    const sc = (1 + (Math.sin(t) * 0.5 + 0.5) * 0.22).toFixed(3);
    const op = (0.75 + (Math.sin(t) * 0.5 + 0.5) * 0.25).toFixed(3);

    const frameSvg = svg
      .replace('<g id="icon-badge">', `<g id="icon-badge" transform="translate(0,${dy})">`)
      .replace(
        '<circle id="spark" cx="88" cy="24" r="5" fill="#22D3EE"/>',
        `<circle id="spark" cx="88" cy="24" r="${(5 * parseFloat(sc)).toFixed(2)}" fill="#22D3EE" opacity="${op}"/>`
      );

    await page.setContent(`<html><body style="margin:0;background:transparent;">${frameSvg}</body></html>`);
    const buf = await page.screenshot({ omitBackground: true });
    fs.writeFileSync(path.join(tmpDir, `f_${String(i).padStart(3, '0')}.png`), buf);
    if (i === 0) {
      fs.writeFileSync(path.join(assetsDir, 'shopverse-logo-static.png'), buf);
    }
  }

  await browser.close();

  const gifOut = path.join(assetsDir, 'shopverse-logo-animated.gif');
  const filter = '[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128';
  execSync(`ffmpeg -y -framerate 16 -i "${tmpDir}/f_%03d.png" -filter_complex "${filter}" -loop 0 "${gifOut}"`, {
    stdio: 'inherit',
  });

  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('Generated shopverse-logo-static.png and shopverse-logo-animated.gif');
})();
