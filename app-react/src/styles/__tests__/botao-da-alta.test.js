import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const raiz = resolve(process.cwd(), "src");
const indexCss = readFileSync(join(raiz, "styles/index.css"), "utf8");
const altaCss = readFileSync(join(raiz, "features/alta/alta.css"), "utf8");

// ---------- o rótulo que saía por fora do botão ----------
// O botão da descoberta usa o `.con-btn`, e abaixo de 560px o
// `index.css` reescreve esse botão com `white-space: nowrap` e
// `display: inline-flex` — uma regra pensada para os chips de uma
// palavra do social.
//
// "＋ Quero começar" e "Abrir na minha estante" têm duas e quatro. Medido
// no Chromium a 360px, ANTES da correção: o texto saía 21px por fora da
// borda do botão e a linha da semana media 359px numa janela de 340 — a
// página inteira ganhava rolagem horizontal, que é o defeito que a
// varredura de telas existe para caçar.
//
// Nenhum teste de unidade mede pixel, então o que dá para travar em
// texto é a regra: a folha da alta precisa desfazer as duas coisas. Se
// alguém apagar o desfazimento (ou o `index.css` mudar de ideia sobre o
// `nowrap`), este teste cai antes de a próxima varredura rodar.
describe("o rótulo do botão de descoberta pode quebrar em duas linhas", () => {
  const bloco = altaCss.slice(altaCss.indexOf(".em-alta-add,\n.popular-add {"));
  const regra = bloco.slice(0, bloco.indexOf("}"));

  it("a regra cobre os botões das DUAS listas", () => {
    expect(bloco.startsWith(".em-alta-add,\n.popular-add {")).toBe(true);
  });

  it("desfaz o `nowrap` e o `inline-flex` que o celular impõe ao `.con-btn`", () => {
    expect(regra).toMatch(/white-space:\s*normal/);
    expect(regra).toMatch(/display:\s*block/);
    // Sem isto a segunda linha fica encostada à esquerda dentro de um
    // botão centrado.
    expect(regra).toMatch(/text-align:\s*center/);
  });

  // A razão da regra acima. No dia em que ela sumir do `index.css`, o
  // desfazimento vira peso morto — e é melhor descobrir por um teste
  // vermelho do que deixá-lo lá por mais dois anos.
  it("e o `.con-btn` do celular continua sendo o motivo", () => {
    const celular = indexCss.slice(indexCss.indexOf("@media (max-width: 559px)"));
    const conBtn = celular.slice(celular.indexOf("\n    .con-btn {"));
    expect(conBtn.slice(0, conBtn.indexOf("}"))).toMatch(/white-space:\s*nowrap/);
  });
});
