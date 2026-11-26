// node fotos.cjs <base> <pasta> <prefixo> rota[:rolar][@clicar] ...
const { chromium } = require("playwright");
(async () => {
  const [base, pasta, prefixo, ...rotas] = process.argv.slice(2);
  const navegador = await chromium.launch();
  for (const item of rotas) {
    const [rotaRolar, clicar] = item.split("@");
    const [rota, rolar = "0"] = rotaRolar.split(":");
    const ctx = await navegador.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, colorScheme: "dark", isMobile: true, hasTouch: true, locale: "pt-BR" });
    const p = await ctx.newPage();
    const erros = [];
    p.on("pageerror", (e) => erros.push(String(e).slice(0, 200)));
    await p.goto(base + rota, { waitUntil: "load", timeout: 60000 });
    await p.waitForTimeout(5000);
    if (clicar) { await p.getByLabel(clicar, { exact: true }).first().click(); await p.waitForTimeout(1500); }
    if (Number(rolar)) { await p.mouse.move(206, 500); await p.mouse.wheel(0, Number(rolar)); await p.waitForTimeout(900); }
    const nome = `${pasta}/${prefixo}-${(rota.replace(/\W+/g, "") || "pilha")}${Number(rolar) ? "-" + rolar : ""}${clicar ? "-" + clicar.replace(/\W+/g, "") : ""}.png`;
    await p.screenshot({ path: nome });
    console.log(nome.split("/").pop(), erros.length ? "ERROS: " + erros.join(" | ") : "");
    await ctx.close();
  }
  await navegador.close();
})();
