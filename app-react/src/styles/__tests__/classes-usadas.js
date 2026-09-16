// ---------- quem usa cada classe ----------
// Os testes de fronteira entre folhas (`css-do-social`, `css-da-estante`)
// fazem a mesma pergunta: "esta classe aparece em algum componente de
// FORA da feature?". A resposta decide se uma regra pode viajar numa
// folha separada, e uma classe perdida aqui vira tela sem estilo.
//
// A leitura por `className=[{]?["`]([^"`]*)["`]` que estes testes usavam
// parava no primeiro `"` de dentro do `${}`:
//
//   className={`meta-bar ${completa ? "batida" : ""}`}
//
// ela via `meta-bar` e perdia `batida` — e `batida` parecia exclusiva de
// uma feature que não a usava sozinha. Foi assim que o `.meta-bar` e o
// `.meta-bar.batida` quase acabaram em folhas diferentes, com o segundo
// deixando de vencer o primeiro.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Todo `.js`/`.jsx` de produção abaixo de `dir`. Teste não conta: ele
// cita classe para consultar a tela, não para pintá-la.
export function arquivosDeCodigo(dir, saida = []) {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      if (nome !== "__tests__") arquivosDeCodigo(caminho, saida);
    } else if (/\.jsx?$/.test(nome) && !/\.test\.jsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

// O valor do atributo: `"..."` ou `{...}` com as chaves balanceadas.
// Balancear exige pular o que está dentro de texto, senão uma chave
// escrita num literal fecha o atributo cedo demais.
function valorDoAtributo(fonte, i) {
  if (fonte[i] === '"' || fonte[i] === "'") {
    const fim = fonte.indexOf(fonte[i], i + 1);
    return fim === -1 ? null : fonte.slice(i + 1, fim);
  }
  if (fonte[i] !== "{") return null;
  let profundidade = 0;
  let aspas = null;
  for (let j = i; j < fonte.length; j++) {
    const c = fonte[j];
    if (aspas) {
      if (c === "\\") j++;
      else if (c === aspas) aspas = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") aspas = c;
    else if (c === "{") profundidade++;
    else if (c === "}" && --profundidade === 0) return fonte.slice(i + 1, j);
  }
  return null;
}

// Dentro do valor, só o que está em texto é nome de classe: um
// identificador solto (`completa`, `obra.tipo`) é variável.
function tokensDeTexto(valor, saida) {
  const literais = [];
  let aspas = null;
  let ini = 0;
  for (let j = 0; j < valor.length; j++) {
    const c = valor[j];
    if (aspas) {
      if (c === "\\") j++;
      else if (c === aspas) {
        literais.push(valor.slice(ini, j));
        aspas = null;
      }
    } else if (c === '"' || c === "'" || c === "`") {
      aspas = c;
      ini = j + 1;
    }
  }
  // Sem aspas nenhuma o valor veio do caminho `className="..."`, que já
  // é o texto inteiro.
  if (!literais.length) literais.push(valor);
  for (const l of literais) for (const t of l.match(/[a-zA-Z][\w-]*/g) || []) saida.add(t);
}

export function classesDe(caminhos) {
  const saida = new Set();
  for (const caminho of caminhos) {
    const fonte = readFileSync(caminho, "utf8");
    // ---------- `className` não é o único nome ----------
    // Componentes desta base recebem classe por prop com outro nome:
    // `classe` (o `Avatar`) e `classeNome` (o `NomeComSelo`). Para o
    // navegador é a mesma coisa; para este scanner era invisível.
    //
    // O defeito que isso causou, e que é o motivo desta lista existir:
    // quando o avatar do `SugestoesCard` virou
    // `<Avatar classe="sugestao-avatar">`, a classe sumiu do conjunto do
    // social. A regra `.tem-acento .sugestao-avatar` da folha adiada
    // deixou de parecer exclusiva do social, e o teste acusou vazamento
    // de `tem-acento` — um alarme certo sobre uma causa errada.
    //
    // `\b` antes de cada nome para `classeNome` não casar com a regra de
    // `classe`, e vice-versa.
    for (const m of fonte.matchAll(/\b(?:className|classeNome|classe)\s*=\s*/g)) {
      const valor = valorDoAtributo(fonte, m.index + m[0].length);
      if (valor !== null) tokensDeTexto(valor, saida);
    }
    // Fora do JSX a classe também aparece, e ignorá-la é o mesmo erro.
    for (const m of fonte.matchAll(/classList\.\w+\(([^)]*)\)|\.className\s*=\s*([^;\n]+)/g))
      tokensDeTexto(m[1] ?? m[2], saida);
  }
  return saida;
}

// Os seletores de primeiro nível de uma folha, com o corpo de fora.
// O seletor INTEIRO, e não a última linha dele: uma lista quebrada em
// várias linhas (`.a::after,\n.b::after,\n.c::after`) tem de ser lida
// como uma coisa só — ler só a última faria `.c` parecer sozinha, e uma
// regra compartilhada seria acusada de estar no lugar errado.
export const seletores = (css) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, " ").matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) =>
    m[1].trim()
  );

export const classesDoSeletor = (sel) =>
  (sel.match(/\.([a-zA-Z][\w-]*)/g) || []).map((c) => c.slice(1));

// ---------- a classe que atravessa a fronteira, de verdade ----------
// A pergunta que os testes de fronteira fazem é: "algum componente de
// FORA desenha uma classe que só existe nesta folha adiada?" — porque
// esse componente abriria sem estilo.
//
// Perguntar "alguma classe do seletor é usada fora?" responde errado
// para regra ESCOPADA. `.sessao-painel-acoes button.danger` cita
// `danger`, que o Card também usa; mas a regra só alcança quem estiver
// dentro de `.sessao-painel-acoes`, que é exclusiva da sessão. O Card
// não perde nada, porque nunca ganharia nada dali.
//
// A pergunta certa é sobre a REGRA: se ela exige ao menos uma classe
// exclusiva do dono, ela não tem como valer fora do dono. Só quando
// nenhuma das classes é exclusiva é que a regra pode estar no arquivo
// errado.
export function classesQueVazam(css, deFora, soDoDono) {
  const vazam = [];
  for (const sel of seletores(css)) {
    const classes = classesDoSeletor(sel);
    if (!classes.length) continue;
    if (classes.some((c) => soDoDono.has(c))) continue;
    for (const c of classes) if (deFora.has(c)) vazam.push(c);
  }
  return [...new Set(vazam)];
}
