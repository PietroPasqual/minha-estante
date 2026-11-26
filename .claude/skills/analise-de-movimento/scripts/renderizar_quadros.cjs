// Uso: node renderizar_quadros.cjs PAGINA.html PASTA_SAIDA LARGURA ALTURA FPS N_QUADROS
// Pausa TODAS as animações/transições CSS em i/fps e tira uma captura por quadro (determinístico).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [pagina, out, w, h, fps, n] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6], +process.argv[7]];
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.goto('file://' + require('path').resolve(pagina)); await p.waitForTimeout(500);
  for (let i = 0; i < n; i++) {
    await p.evaluate((t) => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t; }), i * 1000 / fps);
    await p.screenshot({ path: `${out}/m${String(i + 1).padStart(3, '0')}.png` });
  }
  await b.close();
})();
