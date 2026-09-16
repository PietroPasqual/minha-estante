import { gzipSync } from "node:zlib";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// ---------- Trava de tamanho do bundle ----------
// O peso do app foi medido à mão e escrito no `HomePage.jsx` e no README.
// Sem uma trava, essa medição vira histórica no primeiro `npm install`
// distraído — e num app que abre no celular, é justamente o número que
// não pode escorregar em silêncio.
//
// ---------- por que sem biblioteca ----------
// Um projeto que cuida do próprio peso não devia ganhar uma dependência
// para medir peso. `zlib` e `fs` já vêm no Node, e a conta é uma soma.
//
// ---------- o teto cobra a ENTRADA, e isso mudou em 16/09/2026 ----------
// Até aqui ele cobrava a soma de `dist/assets` inteira. O defeito estava
// medido e escrito: entre duas entregas o total subiu 9,1 kB enquanto o
// que o navegador baixa ao abrir subiu 2,2. A trava tratava como iguais
// um kilobyte que todo mundo paga e um que quase ninguém paga — e o
// efeito era o contrário do desejado, porque dividir o código em pedaços
// adiados não movia o número. Uma trava que não recompensa a coisa certa
// é uma trava que se aprende a ignorar.
//
// Agora quem passa ou não passa é a entrada. A soma da pasta continua
// medida e impressa em todo relatório, porque ela responde "quanto
// código existe" e isso não deixou de importar.
//
// ---------- o que isso abre mão, e é consciente ----------
// Um pedaço adiado pode crescer sem limite sem a trava dizer nada. Foi a
// escolha: UM teto, sobre o número que descreve o custo de abrir o site.
// Dois tetos seriam duas decisões, e a segunda não foi tomada. O total
// impresso é o que mantém o crescimento visível — quem ler o relatório
// vê os dois números lado a lado.
//
// ---------- nenhum dos dois é o que o navegador realmente baixa ----------
// São RÉGUAS, não promessas: o Cloudflare comprime com os parâmetros
// dele (e hoje serve Brotli para quase todo mundo, que é menor). O que
// importa é a COMPARABILIDADE: mesmo critério, mesmo nível de
// compressão, dois commits diferentes. Por isso o nível é fixado em 9 e
// não deixado no padrão, que já mudou de valor entre versões do Node.
export const NIVEL = 9;

export const PASTA_PADRAO = "dist/assets";

// A pasta ACIMA dos assets, que é onde mora o `index.html`. Ela existe
// porque a medição da entrada precisa saber o que a PÁGINA pede, e isso
// só está escrito lá.
export const DIST_PADRAO = "dist";

export function medirPasta(pasta) {
  const arquivos = readdirSync(pasta)
    .filter((nome) => statSync(join(pasta, nome)).isFile())
    .map((nome) => ({
      nome,
      gzip: gzipSync(readFileSync(join(pasta, nome)), { level: NIVEL }).length,
    }))
    .sort((a, b) => b.gzip - a.gzip);

  return { arquivos, total: arquivos.reduce((soma, a) => soma + a.gzip, 0) };
}

// ---------- o número que o teto cobra: o que alguém BAIXA ao abrir ----------
// A soma da pasta responde "quanto código existe"; esta responde "quanto
// custa abrir o site". Ninguém baixa a pasta: metade dela é pedaço
// adiado, que só desce para quem abre aquela tela.
//
// ---------- e desde 16/09/2026 é ELA que o teto cobra ----------
// A decisão que faltava foi tomada: o valor do teto está escrito no
// `orcamento.json`, em `teto_entrada_gzip_bytes`, com o motivo ao lado.
//
// ---------- o que conta como "entrada" ----------
// O que o `index.html` referencia por `src` ou `href` dentro de
// `/assets/`: o script de entrada, os `modulepreload` e as folhas. É o
// que o navegador pede ANTES de qualquer navegação. `modulepreload` é
// pedido junto de propósito — é para isso que ele existe.
/**
 * @param {string} dist  a pasta do build (a que contém `index.html`)
 * @returns {{ arquivos: string[], total: number }|null} nulo quando não
 *   há `index.html` para ler — quem chama decide se isso é erro
 */
export function medirEntrada(dist) {
  let html;
  try {
    html = readFileSync(join(dist, "index.html"), "utf8");
  } catch {
    // Sem `index.html` não há o que medir, e isso NÃO é falha: o
    // `medirPasta` continua respondendo, e o relatório só omite a linha.
    // Estourar aqui faria a trava inteira depender de um detalhe do
    // build que ela não cobra.
    return null;
  }
  // `new Set` porque um arquivo pode ser referenciado duas vezes (o
  // `modulepreload` e o `script` do mesmo módulo), e contá-lo duas vezes
  // inventaria peso que ninguém baixa duas vezes.
  const nomes = [
    ...new Set(
      [...html.matchAll(/(?:src|href)="\/assets\/([^"]+)"/g)]
        .map((m) => m[1])
        .filter((n) => /\.(js|css)$/.test(n))
    ),
  ];
  const arquivos = nomes.filter((n) => existsSync(join(dist, "assets", n)));
  const total = arquivos.reduce(
    (soma, n) => soma + gzipSync(readFileSync(join(dist, "assets", n)), { level: NIVEL }).length,
    0
  );
  return { arquivos, total };
}

// Uma casa decimal e vírgula, como os números que já estão no README
// ("186,1 kB"): o relatório é lido por gente, e comparado com o de lá.
export const emKb = (bytes) => `${(bytes / 1024).toFixed(1).replace(".", ",")} kB`;

export function conferir({ total, teto }) {
  const folga = teto - total;
  return {
    ok: folga >= 0,
    folga,
    // A mensagem carrega o teto e a sobra porque ela é o que aparece no
    // log do CI: quem vê o vermelho precisa saber de quanto passou sem
    // abrir mais nada.
    texto:
      folga >= 0
        ? `Entrada em ${emKb(total)} (gzip -${NIVEL}); teto de ${emKb(teto)}, sobram ${emKb(folga)}.`
        : `Entrada em ${emKb(total)} (gzip -${NIVEL}) passou o teto de ${emKb(teto)} em ${emKb(-folga)}.`,
  };
}

/**
 * O veredito primeiro, o contexto depois.
 *
 * `entrada` é o número cobrado; `total` é a soma da pasta, que segue
 * impressa porque é ela que mostra um pedaço adiado engordando — o que o
 * teto, de propósito, deixou de cobrar.
 *
 * Sem `entrada` (build sem `index.html`) não há o que cobrar, e o
 * relatório diz isso em vez de cair no total em silêncio: uma trava que
 * se desarma sozinha e não avisa é pior que não ter trava.
 */
export function relatorio({ arquivos, total, teto, quantos = 5, entrada = null }) {
  const maiores = arquivos.slice(0, quantos).map((a) => `  ${emKb(a.gzip).padStart(9)}  ${a.nome}`);
  const veredito = entrada
    ? [
        conferir({ total: entrada.total, teto }).texto,
        `A pasta inteira soma ${emKb(total)} em ${arquivos.length} arquivos; ` +
          `a diferença é pedaço adiado, que o teto não cobra.`,
      ]
    : [`Sem index.html: não deu para medir a entrada, e o teto não foi conferido.`];
  return [...veredito, "", `Os ${quantos} maiores da pasta:`, ...maiores].join("\n");
}

// ---------- o teto mora num arquivo próprio ----------
// E não escondido no YAML do CI: subir o teto tem de ser uma linha
// visível no diff, com o motivo no commit que a sobe.
//
// O campo mudou de nome junto com o que ele cobra
// (`teto_gzip_bytes` -> `teto_entrada_gzip_bytes`), e não foi economia de
// digitação: um `orcamento.json` antigo, com o teto da PASTA, tem um
// número ~40% maior. Se o campo tivesse o mesmo nome, ele seria lido
// como teto de entrada e a trava passaria a aceitar quase 100 kB a mais
// sem ninguém perceber. Com o nome novo, o arquivo velho estoura aqui —
// que é o jeito certo de um esquecimento virar erro.
export function lerTeto(caminho) {
  const { teto_entrada_gzip_bytes: teto } = JSON.parse(readFileSync(caminho, "utf8"));
  if (!Number.isFinite(teto) || teto <= 0)
    throw new Error(`orçamento sem teto utilizável: ${JSON.stringify(teto)}`);
  return teto;
}

// Só quando rodado como comando (`node scripts/orcamento.js`). Importado
// pelo teste, nada disto acontece — senão bastaria abrir o teste sem ter
// buildado para ele estourar num `dist/assets` que não existe.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const teto = lerTeto(new URL("../orcamento.json", import.meta.url));
  const { arquivos, total } = medirPasta(PASTA_PADRAO);
  const entrada = medirEntrada(DIST_PADRAO);
  console.log(relatorio({ arquivos, total, teto, entrada }));
  // Sem entrada não há veredito, e sair 0 seria dizer "passou" sobre uma
  // conferência que não aconteceu. Sai 1 — o relatório logo acima já
  // explicou o porquê.
  if (!entrada || !conferir({ total: entrada.total, teto }).ok) process.exit(1);
}
