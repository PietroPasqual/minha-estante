import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { blocosEmbutidos, hashDe, trocarScriptSrc } from "../../plugins/csp-por-hash";

// ---------- a CSP deixou de ter `'unsafe-inline'` ----------
// Enquanto ela dizia `'unsafe-inline'`, o `script-src` não era barreira
// contra script injetado — que é o principal motivo de a CSP existir. O
// plugin troca isso pelo hash de cada script embutido, e o hash sai do
// HTML gerado, no fim do build: não há hash escrito em lugar nenhum para
// alguém esquecer de atualizar.
//
// O que este arquivo guarda é o que o navegador não avisa. Um hash
// errado não estoura no build — ele estoura na tela de quem abrir o
// site, e só lá.

const raiz = resolve(process.cwd());
const indexHtml = readFileSync(resolve(raiz, "index.html"), "utf8");
const headers = readFileSync(resolve(raiz, "public/_headers"), "utf8");
const viteConfig = readFileSync(resolve(raiz, "vite.config.js"), "utf8");

describe("achar os scripts embutidos", () => {
  it("pega o bloco embutido e ignora o que tem src", () => {
    const blocos = blocosEmbutidos(
      `<script>um()</script><script src="/a.js"></script><script>dois()</script>`
    );
    expect(blocos).toEqual(["um()", "dois()"]);
  });

  // `<script type="module" src="/src/main.jsx">` é o bundle: ele já é
  // coberto por `'self'`. Dar hash a ele seria hash de string vazia.
  it("o `src` com atributos antes dele continua sendo ignorado", () => {
    expect(blocosEmbutidos(`<script type="module" src="/main.js"></script>`)).toEqual([]);
  });

  // O `application/ld+json` do outro plugin também é `<script>` embutido.
  // Medido no Chromium: sem os hashes, uma CSP de `script-src 'self'`
  // recusa TRÊS blocos — o JSON-LD não, porque bloco de dado não é
  // executado. Ele entra na lista mesmo assim: custa uma entrada e não
  // depende de qual navegador decidiu o quê.
  it("bloco de dado entra junto", () => {
    expect(blocosEmbutidos(`<script type="application/ld+json">{"a":1}</script>`)).toEqual([
      '{"a":1}',
    ]);
  });

  it("o index.html real tem os três blocos que precisam rodar antes do bundle", () => {
    const blocos = blocosEmbutidos(indexHtml);
    expect(blocos.length).toBe(3);
    expect(blocos.join("\n")).toContain("me-theme");
    expect(blocos.join("\n")).toContain("carga-inicial");
    expect(blocos.join("\n")).toContain("serviceWorker");
  });
});

describe("o hash é o que o navegador vai calcular", () => {
  // Valor de fora, conferido com `openssl dgst -sha256` e com o
  // `hashlib` do Python: um teste que recalcula com o mesmo `createHash`
  // do código passa mesmo quando os dois estão errados juntos.
  it("é o sha256 do conteúdo em base64, no formato da CSP", () => {
    expect(hashDe("alert(1)")).toBe("'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='");
  });

  // Um espaço a mais e o navegador recusa o bloco — é este o motivo de o
  // hash sair do HTML GERADO, e não do arquivo de origem.
  it("um caractere a mais muda o hash", () => {
    expect(hashDe("alert(1)")).not.toBe(hashDe("alert(1) "));
  });

  it("bate com o sha256 de referência do bloco real do tema", () => {
    const tema = blocosEmbutidos(indexHtml).find((b) => b.includes("me-theme"));
    const esperado = createHash("sha256").update(tema, "utf8").digest("base64");
    expect(hashDe(tema)).toBe(`'sha256-${esperado}'`);
  });
});

describe("a troca no _headers", () => {
  const linha = (src) =>
    `/*\n  Content-Security-Policy: default-src 'self'; script-src ${src}; worker-src 'self'\n`;

  it("tira o `'unsafe-inline'` e põe os hashes", () => {
    const saida = trocarScriptSrc(linha("'self' 'unsafe-inline'"), ["'sha256-aaa='"]);
    expect(saida).toContain("script-src 'self' 'sha256-aaa=';");
    expect(saida).not.toContain("'unsafe-inline'");
  });

  it("não encosta no resto da política", () => {
    const saida = trocarScriptSrc(linha("'self' 'unsafe-inline'"), ["'sha256-aaa='"]);
    expect(saida).toContain("default-src 'self';");
    expect(saida).toContain("worker-src 'self'");
  });

  // ---------- falhar alto é o ponto ----------
  // Um `_headers` escrito pela metade é a pior saída: ou o site quebra em
  // produção, ou volta a ficar sem proteção — e as duas só apareceriam
  // depois do deploy.
  it("estoura se não houver script embutido nenhum", () => {
    expect(() => trocarScriptSrc(linha("'self' 'unsafe-inline'"), [])).toThrow(/nenhum script/);
  });

  it("estoura se não achar o script-src", () => {
    expect(() => trocarScriptSrc("/*\n  X-Frame-Options: DENY\n", ["'sha256-aaa='"])).toThrow(
      /script-src/
    );
  });

  // Sem isto, rodar o plugin duas vezes sobre o mesmo arquivo empilharia
  // hashes; e uma mudança feita à mão seria apagada sem ninguém ver.
  it("estoura se alguém já mexeu no script-src à mão", () => {
    expect(() => trocarScriptSrc(linha("'self' 'sha256-velho='"), ["'sha256-aaa='"])).toThrow(
      /mexeu nele à mão/
    );
  });

  // ---------- o `script-src` como ÚLTIMA diretiva ----------
  // Hoje ele tem `;` depois, e por isso a versão anterior desta troca
  // funcionava. Ela lia até o próximo `;` sem excluir a quebra de linha:
  // bastava alguém reordenar as diretivas para o recorte atravessar o
  // fim da linha e reescrever o `X-Frame-Options` para dentro da CSP.
  it("não atravessa o fim da linha quando não há `;` no fim", () => {
    const arquivo =
      "/*\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'\n  X-Frame-Options: DENY\n";
    const saida = trocarScriptSrc(arquivo, ["'sha256-aaa='"]);

    expect(saida).toContain("script-src 'self' 'sha256-aaa='\n");
    expect(saida, "o cabeçalho seguinte foi engolido pela CSP").toContain(
      "\n  X-Frame-Options: DENY"
    );
  });
});

describe("as duas pontas que o plugin sozinho não garante", () => {
  // Se alguém tirar o plugin do config, o build volta a publicar
  // `'unsafe-inline'` — sem erro, sem aviso, e sem nada na tela.
  it("o vite.config.js registra o plugin, depois do que injeta script", () => {
    expect(viteConfig).toContain("cspPorHash()");
    expect(viteConfig.indexOf("apresentacaoNoHtml()")).toBeLessThan(
      viteConfig.indexOf("cspPorHash()")
    );
  });

  // O valor de partida precisa continuar existindo: o plugin TROCA, e
  // estoura se não achar o que trocar.
  it("o _headers de origem ainda tem o `'unsafe-inline'` que o plugin troca", () => {
    expect(headers).toMatch(/script-src [^;]*'unsafe-inline'/);
  });

  // ---------- o que o hash NÃO alcança ----------
  // Atributo de evento não tem hash: sem `'unsafe-inline'`, todo
  // `onclick=` do documento é bloqueado. O botão "Recarregar" da tela de
  // erro tinha um, e ele continuaria desenhado sem fazer nada — na única
  // tela onde a pessoa já está presa.
  it("o index.html não tem atributo de evento embutido", () => {
    const achados = indexHtml.match(/\son[a-z]+\s*=\s*["']/gi) || [];
    expect(achados, "atributo de evento é bloqueado pela CSP de hash").toEqual([]);
  });
});

// O clique do botão que substituiu o `onclick=` é guardado onde esse
// bloco já tinha casa: `recuperacao.test.js`, que executa o script do
// index.html com um mundo de mentira. Duplicar aqui seria manter duas
// versões do mesmo teste.
