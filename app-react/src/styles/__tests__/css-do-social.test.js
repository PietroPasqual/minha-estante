import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";

// ---------- a fronteira entre as duas folhas ----------
// `social.css` viaja no pedaço do social; `index.css` é o que TODO MUNDO
// baixa para ver a estante. A divisão só se sustenta enquanto ninguém
// atravessar a linha, e atravessar é fácil dos dois lados:
//
//   uma regra do social escrita no index.css volta a pesar para quem
//   nunca abre o social — e nada na tela denuncia;
//
//   uma classe do social usada num componente de FORA fica sem estilo
//   até alguém abrir o social, que é o defeito que o `perfil.css` teve
//   de evitar quando o Feed virou seção própria.

const raiz = resolve(process.cwd(), "src");
const indexCss = readFileSync(join(raiz, "styles/index.css"), "utf8");
const socialCss = readFileSync(join(raiz, "features/social/social.css"), "utf8");

function arquivos(dir, saida = []) {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      if (nome !== "__tests__") arquivos(caminho, saida);
    } else if (/\.jsx?$/.test(nome) && !/\.test\.jsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

const classesDe = (caminhos) => {
  const fora = new Set();
  for (const c of caminhos)
    for (const m of readFileSync(c, "utf8").matchAll(/className=[{]?[`"]([^`"]*)[`"]/g))
      for (const t of m[1].match(/[a-zA-Z][\w-]*/g) || []) fora.add(t);
  return fora;
};

const DO_SOCIAL = classesDe(arquivos(join(raiz, "features/social")));
const DE_FORA = classesDe(arquivos(raiz).filter((c) => !c.includes(`features${sep}social`)));
const SO_DO_SOCIAL = [...DO_SOCIAL].filter((c) => !DE_FORA.has(c));

// Os seletores de primeiro nível de uma folha, com o corpo de fora.
// O seletor INTEIRO, e não a última linha dele: uma lista quebrada em
// várias linhas (`.a::after,\n.b::after,\n.c::after`) tem de ser lida
// como uma coisa só — ler só a última faria `.c` parecer sozinha, e uma
// regra compartilhada seria acusada de estar no lugar errado.
const seletores = (css) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, " ").matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) =>
    m[1].trim()
  );

const classesDoSeletor = (sel) => (sel.match(/\.([a-zA-Z][\w-]*)/g) || []).map((c) => c.slice(1));

describe("a folha do social existe e é carregada com o social", () => {
  it("tem conteúdo", () => {
    expect(socialCss.length).toBeGreaterThan(2000);
  });

  // Não é UMA porta: são a seção social, a estante e o perfil de um
  // amigo, e cinco modais — todos adiados, e todos alcançáveis sem
  // passar pelos outros. Faltar o import em um deles é abrir a tela sem
  // estilo nenhum.
  it("toda porta adiada do social importa a folha", () => {
    const portas = [
      "Social",
      "EstanteAmigo",
      "PerfilAmigo",
      "ComentariosModal",
      "NovoPostModal",
      "RepostarModal",
      "RankingModal",
      "RecomendarModal",
    ];
    const sem = portas.filter(
      (nome) =>
        !readFileSync(join(raiz, `features/social/${nome}.jsx`), "utf8").includes(
          'import "./social.css"'
        )
    );
    expect(sem, "porta do social sem a folha").toEqual([]);
  });
});

describe("nada do social sobrou no arquivo que todo mundo baixa", () => {
  // Uma regra cujas classes são TODAS exclusivas do social não tem o que
  // fazer no index.css: ela pesa para quem nunca abre a seção.
  it("o index.css não guarda regra que só o social usa", () => {
    const soDoSocial = new Set(SO_DO_SOCIAL);
    const sobrando = seletores(indexCss).filter((sel) => {
      const cs = classesDoSeletor(sel);
      return cs.length > 0 && cs.every((c) => soDoSocial.has(c));
    });
    expect([...new Set(sobrando)]).toEqual([]);
  });
});

describe("nada de fora do social depende da folha adiada", () => {
  // O caminho contrário, e o mais perigoso: uma classe que ficou na
  // folha do social mas é usada por um componente que aparece antes
  // dela chegar. A tela abre sem estilo, e o defeito só aparece para
  // quem NÃO passou pelo social primeiro.
  it("toda classe de social.css é usada só por componentes do social", () => {
    const usadasFora = [];
    for (const sel of seletores(socialCss))
      for (const c of classesDoSeletor(sel)) if (DE_FORA.has(c)) usadasFora.push(c);
    expect([...new Set(usadasFora)]).toEqual([]);
  });

  // As 26 regras que dividem seletor com outra feature (`.card`,
  // `.chip`, `.avatar`…) continuam no index.css de propósito. Se alguém
  // as levar junto, a estante fica sem estilo até abrir o social.
  it("as regras compartilhadas continuam no index.css", () => {
    const compartilhadas = seletores(indexCss).filter((sel) => {
      const cs = classesDoSeletor(sel);
      return cs.some((c) => DO_SOCIAL.has(c)) && cs.some((c) => !SO_DO_SOCIAL.includes(c));
    });
    expect(compartilhadas.length).toBeGreaterThan(10);
  });
});
