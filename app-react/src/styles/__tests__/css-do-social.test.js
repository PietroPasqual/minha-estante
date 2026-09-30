import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import {
  arquivosDeCodigo,
  classesDe,
  classesDoSeletor,
  classesQueVazam,
  seletores,
} from "./classes-usadas.js";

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

// A leitura de `className` mora no `classes-usadas.js` desde que o
// recorte da estante mostrou que a regex antiga perdia a classe escrita
// dentro de um `${}` — o arquivo explica o caso. O social passou na
// leitura nova sem precisar mudar de lugar nenhuma regra.
const DO_SOCIAL = classesDe(arquivosDeCodigo(join(raiz, "features/social")));
const DE_FORA = classesDe(
  arquivosDeCodigo(raiz).filter((c) => !c.includes(`features${sep}social`))
);
const SO_DO_SOCIAL = [...DO_SOCIAL].filter((c) => !DE_FORA.has(c));

describe("a folha do social existe e é carregada com o social", () => {
  it("tem conteúdo", () => {
    expect(socialCss.length).toBeGreaterThan(2000);
  });

  // Não é UMA porta: são a seção social, a estante e o perfil de um
  // amigo, e quatro modais — todos adiados, e todos alcançáveis sem
  // passar pelos outros. Faltar o import em um deles é abrir a tela sem
  // estilo nenhum.
  //
  // Eram cinco modais: o do ranking virou a aba "ranking" do Social
  // (30/09) e deixou de ser porta própria — ele chega junto com o
  // `Social.jsx`, que já importa a folha.
  it("toda porta adiada do social importa a folha", () => {
    const portas = [
      "Social",
      "FeedCard",
      "EstanteAmigo",
      "PerfilAmigo",
      "ComentariosModal",
      "NovoPostModal",
      "RepostarModal",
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
  it("nenhuma regra da folha vale para componente de fora", () => {
    expect(classesQueVazam(socialCss, DE_FORA, new Set(SO_DO_SOCIAL))).toEqual([]);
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
