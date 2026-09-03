import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// ---------- O `'unsafe-inline'` que a CSP carregava ----------
// O `index.html` tem três blocos de script embutidos que precisam rodar
// ANTES do bundle: o que aplica o tema salvo (senão a tela pisca no tema
// errado), o que segura a falha de carregar o módulo, e o do registro do
// service worker. Enquanto o `script-src` dizia `'unsafe-inline'`, a CSP
// deixava de ser barreira contra script injetado — que é o principal
// motivo de ela existir.
//
// As duas saídas óbvias foram descartadas com razão, e continuam
// descartadas: mover os três para arquivos próprios muda o MOMENTO em
// que rodam (é por serem embutidos que eles rodam antes da pintura), e
// hash escrito à mão quebra o site em silêncio na primeira edição do
// HTML.
//
// ---------- a terceira saída: hash DERIVADO ----------
// O mesmo desenho do `apresentacao-no-html.js`, que deriva a
// apresentação do `guia.js` em vez de repeti-la à mão. Aqui o hash sai
// do HTML **gerado**, no fim do build: editar um script embutido
// recalcula sozinho, e a armadilha do hash desatualizado deixa de
// existir porque não há hash escrito em lugar nenhum.
//
// ---------- o que muda junto, e não é de graça ----------
// Hash não alcança atributo de evento. Sem `'unsafe-inline'`, todo
// `onclick=` do documento é bloqueado — o `index.html` tinha um, no
// botão "Recarregar" da tela de erro, e ele virou `addEventListener`.
// Quem escrever um `onclick=` novo vai encontrá-lo inerte, e sem aviso
// nenhum no lugar onde o escreveu.
//
// ---------- e o service worker de uma versão anterior ----------
// A pergunta óbvia é se um `index.html` velho, guardado no cache, pode
// receber os hashes NOVOS e ser recusado inteiro. Não pode: o cabeçalho
// viaja na `Response`, e o `sw.js` devolve a resposta guardada com os
// cabeçalhos dela. HTML velho anda junto da CSP velha, que é a que bate
// com ele. E a navegação é rede-primeiro: o cache só entra offline.

// Todo `<script>` SEM `src`: é o que a CSP chama de inline, e é o que
// precisa de hash. O `type` não filtra nada de propósito — o
// `application/ld+json` do outro plugin também é um `<script>` embutido,
// e dar hash a ele custa uma entrada e evita depender de qual navegador
// resolveu tratar bloco de dado como script.
export function blocosEmbutidos(html) {
  const blocos = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  for (const m of html.matchAll(re)) if (!/\bsrc\s*=/i.test(m[1])) blocos.push(m[2]);
  return blocos;
}

// O hash é sobre o conteúdo EXATO entre as tags, byte a byte: um espaço
// a mais e o navegador recusa o bloco.
export const hashDe = (conteudo) =>
  `'sha256-${createHash("sha256").update(conteudo, "utf8").digest("base64")}'`;

// ---------- a troca no cabeçalho ----------
// Falha alto em vez de escrever um arquivo pela metade. Um `_headers`
// com a CSP errada é a pior saída possível: ou o site quebra em
// produção, ou ele volta a ficar sem proteção — e as duas só apareceriam
// depois do deploy.
export function trocarScriptSrc(headers, hashes) {
  if (!hashes.length) throw new Error("csp-por-hash: nenhum script embutido no HTML gerado");

  // `[^;\n]` e não `[^;]`: sem excluir a quebra de linha, um `script-src`
  // que fosse a ÚLTIMA diretiva (sem `;` no fim) engoliria as linhas
  // seguintes do arquivo até achar um `;` — e elas seriam reescritas
  // para dentro da CSP, levando junto o `X-Frame-Options`. Hoje ele não
  // é o último, então isso funcionava por sorte.
  const re = /^([^\n]*Content-Security-Policy:[^\n]*?script-src )([^;\n]*)(;|$)/m;
  const achado = headers.match(re);
  if (!achado) throw new Error("csp-por-hash: não achei o `script-src` da CSP no _headers");
  if (!achado[2].includes("'unsafe-inline'"))
    throw new Error(
      "csp-por-hash: o `script-src` do _headers não tem `'unsafe-inline'` para trocar — " +
        "alguém já mexeu nele à mão, e sobrescrever apagaria essa mudança"
    );

  // `'unsafe-inline'` sai, e não fica junto: o navegador IGNORA
  // `'unsafe-inline'` quando há hash na lista, então deixá-lo ali seria
  // só uma linha mentindo sobre o que vale.
  const lista = achado[2]
    .split(/\s+/)
    .filter((f) => f && f !== "'unsafe-inline'")
    .concat(hashes)
    .join(" ");
  return headers.replace(re, `$1${lista}$3`);
}

export default function cspPorHash() {
  return {
    name: "csp-por-hash",
    // O hash tem de sair do HTML FINAL: o `apresentacao-no-html` roda em
    // `transformIndexHtml` e injeta um `<script>` a mais. Calcular antes
    // dele daria lista incompleta, e o bloco injetado seria bloqueado no
    // navegador.
    //
    // ---------- por que `writeBundle`, e não `closeBundle` ----------
    // Este gancho era `closeBundle`, e funcionava porque no rollup ele
    // roda depois de os arquivos estarem no disco. No rolldown (Vite 8)
    // não roda: o build dizia "678 modules transformed" e o `dist/` tinha
    // só os estáticos copiados de `public/` — sem `assets/` e sem
    // `index.html`. O plugin morria com ENOENT lendo um arquivo que
    // ainda não fora escrito.
    //
    // `writeBundle` é o gancho que PROMETE isso nos dois: ele existe
    // justamente para "os arquivos já estão gravados". Continua depois do
    // `transformIndexHtml`, então a lista de blocos segue completa.
    enforce: "post",
    async writeBundle() {
      const saida = "dist";
      const html = await readFile(join(saida, "index.html"), "utf8");
      const caminho = join(saida, "_headers");
      const headers = await readFile(caminho, "utf8");
      const hashes = blocosEmbutidos(html).map(hashDe);
      await writeFile(caminho, trocarScriptSrc(headers, [...new Set(hashes)]));
      console.log(`csp-por-hash: ${hashes.length} blocos embutidos, sem 'unsafe-inline'`);
    },
  };
}
