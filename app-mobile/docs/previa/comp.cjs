// node comp.cjs <saida.png> <titulo> <rotuloA> <imgA> <rotuloB> <imgB>
const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const [saida, titulo, ra, a, rb, b] = process.argv.slice(2);
  const uri = (f) => `data:image/${f.endsWith(".png") ? "png" : "jpeg"};base64,${fs.readFileSync(f).toString("base64")}`;
  const html = `<html><body style="margin:0;background:#16130F;font-family:sans-serif;color:#F1EADC">
  <div style="padding:18px 22px 6px;font:800 30px sans-serif;letter-spacing:.5px">${titulo}</div>
  <div style="display:flex;gap:22px;padding:10px 22px 22px">
   <div><div style="font:800 22px sans-serif;color:#b9b0a0;margin:0 0 8px">${ra}</div><img src="${uri(a)}" style="height:1100px;border:3px solid #444;border-radius:14px"></div>
   <div><div style="font:800 22px sans-serif;color:#FF5A47;margin:0 0 8px">${rb}</div><img src="${uri(b)}" style="height:1100px;border:3px solid #FF5A47;border-radius:14px"></div>
  </div></body></html>`;
  const nav = await chromium.launch();
  const p = await nav.newPage({ viewport: { width: 1200, height: 1220 } });
  await p.setContent(html);
  await p.waitForTimeout(300);
  const larg = await p.evaluate(() => document.body.scrollWidth);
  await p.setViewportSize({ width: larg, height: 1220 });
  await p.screenshot({ path: saida, fullPage: true });
  await nav.close();
  console.log("ok", saida);
})();
