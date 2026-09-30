import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { analisarCss } from "./analisar-css";
import {
  PALETA_PERFIL,
  IDS_DA_PALETA,
  classeDeAcento,
  estiloDeAcento,
} from "../../lib/paletaPerfil";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);

// ---------- por que este arquivo mora aqui, e não ao lado da paleta ----------
// Porque a pergunta que ele faz é sobre o CSS. A paleta guarda catorze
// pares de hex, e eles só significam alguma coisa CONTRA O FUNDO em que
// vão aparecer — e o fundo é `--paper` e `--surface`, que moram no
// index.css e podem mudar sem ninguém abrir o paletaPerfil.js.
//
// Um teste que guardasse os fundos numa constante própria continuaria
// verde no dia em que alguém clareasse o tema escuro. Este lê os dois
// arquivos e mede o par de verdade, com a conta do WCAG — a mesma do
// `contraste-acento.test.js`, que está ao lado e explica o método.

const luminancia = (hex) => {
  const curto = hex.length === 4;
  const cheio = curto
    ? "#" +
      hex
        .slice(1)
        .split("")
        .map((c) => c + c)
        .join("")
    : hex;
  const n = parseInt(cheio.slice(1), 16);
  const canais = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
};

const contraste = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return +((claro + 0.05) / (escuro + 0.05)).toFixed(2);
};

const corpoDe = (sel, contexto = "") => {
  const r = REGRAS.find((x) => x.sel === sel && x.contexto === contexto);
  return r ? r.corpo : null;
};

const blocos = {
  claro: corpoDe(":root"),
  automatico: corpoDe(':root:not([data-theme="light"])', "@media (prefers-color-scheme: dark)"),
  escolhido: corpoDe(':root[data-theme="dark"]'),
};

const token = (bloco, nome) => {
  const m = blocos[bloco].match(new RegExp(`--${nome}:\\s*(#[0-9A-Fa-f]{3,8})`));
  return m && m[1];
};

// Antes de medir: se um bloco sumiu, todo o resto mediria `null` e
// falharia pelo motivo errado.
describe("os fundos vêm do CSS de verdade", () => {
  for (const nome of ["claro", "automatico", "escolhido"]) {
    it(`o bloco ${nome} foi encontrado`, () => {
      expect(blocos[nome], `o seletor do bloco ${nome} mudou`).toBeTruthy();
    });
  }
  it("os dois blocos escuros declaram o mesmo papel e o mesmo fundo", () => {
    expect(token("automatico", "paper")).toBe(token("escolhido", "paper"));
    expect(token("automatico", "surface")).toBe(token("escolhido", "surface"));
  });
});

// ---------- os dois fundos, e por que os DOIS ----------
// O enunciado do recurso pede 4.5:1 contra `--paper`. Só que a cor quase
// nunca aparece sobre o papel: ela aparece dentro de um cartão, que é
// `--surface` — branco puro no tema claro, mais CLARO que o papel. Medir
// só contra o papel deixaria passar um tom que falha justamente onde ele
// é desenhado.
//
// Então mede-se contra os dois, e o mínimo vale para o pior deles.
const FUNDOS = {
  claro: { paper: token("claro", "paper"), surface: token("claro", "surface") },
  escuro: { paper: token("escolhido", "paper"), surface: token("escolhido", "surface") },
};

// 4.5 é o mínimo do WCAG para texto normal, que é como o selo do título
// usa a cor (10px, em cima do cartão). O de 3:1 para elemento gráfico —
// o anel do avatar, a moldura da capa — passa de sobra em qualquer cor
// que já tenha passado nos 4.5, então é o número mais exigente que vale
// a pena guardar.
const MINIMO_TEXTO = 4.5;
const MINIMO_GRAFICO = 3;

describe("toda cor da paleta passa no contraste, nos dois temas", () => {
  for (const cor of PALETA_PERFIL) {
    it(`${cor.nome} lê como texto no tema claro`, () => {
      for (const [onde, fundo] of Object.entries(FUNDOS.claro)) {
        expect(
          contraste(cor.claro, fundo),
          `${cor.id} (${cor.claro}) sobre ${onde} ${fundo} no tema claro`
        ).toBeGreaterThanOrEqual(MINIMO_TEXTO);
      }
    });

    it(`${cor.nome} lê como texto no tema escuro`, () => {
      for (const [onde, fundo] of Object.entries(FUNDOS.escuro)) {
        expect(
          contraste(cor.escuro, fundo),
          `${cor.id} (${cor.escuro}) sobre ${onde} ${fundo} no tema escuro`
        ).toBeGreaterThanOrEqual(MINIMO_TEXTO);
      }
    });

    // Redundante hoje (4.5 > 3), e de propósito: se um dia alguém
    // afrouxar uma cor por ela ser "só o anel", este é o piso que sobra.
    it(`${cor.nome} passa no mínimo de elemento gráfico`, () => {
      expect(contraste(cor.claro, FUNDOS.claro.surface)).toBeGreaterThanOrEqual(MINIMO_GRAFICO);
      expect(contraste(cor.escuro, FUNDOS.escuro.surface)).toBeGreaterThanOrEqual(MINIMO_GRAFICO);
    });

    // ---------- a variação certa para o tema certo ----------
    // Trocar as duas colunas de lugar num par passaria em tudo acima
    // (cada hex é válido em ALGUM tema) e deixaria a cor ilegível no
    // tema em que ela é usada. Esta é a conferência que pega isso: a
    // variação clara tem de ser mais escura que a variação escura.
    it(`${cor.nome} não tem as duas variações trocadas`, () => {
      expect(
        luminancia(cor.claro),
        `${cor.id}: a variação do tema claro tem de ser a mais escura das duas`
      ).toBeLessThan(luminancia(cor.escuro));
    });
  }
});

// ---------- o segundo trabalho da paleta ----------
// Até a cor virar o ACENTO do app ela só tinha um trabalho: ser texto e
// contorno sobre um fundo neutro. É isso que os testes acima medem.
//
// Como acento ela ganhou um trabalho oposto — ser o FUNDO, com texto por
// cima: o `.fab`, a aba ativa, a pílula de convites, a bolha da sessão,
// o `::selection`. E essa é outra conta: um tom que passa com folga
// CONTRA o branco pode reprovar com texto branco EM CIMA dele.
//
// O texto que vai por cima não é escolhido caso a caso — é o
// `--sobre-acento`, que o tema já declarava (branco no claro, quase
// preto no escuro) justamente para não haver 27 cópias da decisão.
// Então são 24 pares para medir, e nenhum deles pode ficar abaixo de
// 4.5.
const SOBRE = {
  claro: token("claro", "sobre-acento"),
  escuro: token("escolhido", "sobre-acento"),
};

describe("toda cor da paleta também serve de FUNDO", () => {
  it("o `--sobre-acento` foi lido dos dois temas", () => {
    expect(SOBRE.claro, "o token do tema claro sumiu").toBeTruthy();
    expect(SOBRE.escuro, "o token do tema escuro sumiu").toBeTruthy();
    // Se os dois fossem iguais, o token não estaria fazendo o trabalho
    // dele: a razão de ele existir é justamente inverter no tema escuro.
    expect(SOBRE.claro).not.toBe(SOBRE.escuro);
  });

  for (const cor of PALETA_PERFIL) {
    it(`${cor.nome} aguenta texto por cima no tema claro`, () => {
      expect(
        contraste(SOBRE.claro, cor.claro),
        `${SOBRE.claro} sobre ${cor.id} (${cor.claro}) no tema claro`
      ).toBeGreaterThanOrEqual(MINIMO_TEXTO);
    });

    it(`${cor.nome} aguenta texto por cima no tema escuro`, () => {
      expect(
        contraste(SOBRE.escuro, cor.escuro),
        `${SOBRE.escuro} sobre ${cor.id} (${cor.escuro}) no tema escuro`
      ).toBeGreaterThanOrEqual(MINIMO_TEXTO);
    });
  }
});

describe("o token que a paleta pinta", () => {
  it("`--acento` nasce valendo o vermelho do app", () => {
    expect(
      blocos.claro,
      "sem o padrão, quem não escolheu cor ficaria com a variável vazia"
    ).toMatch(/--acento:\s*var\(--red\)/);
  });

  // ---------- a regra que prende a cor ao contêiner ----------
  // É a regra central deste recurso escrita em CSS: `--acento` é
  // redefinido numa CLASSE, nunca no `:root`. Se alguém mover isto para
  // o `:root`, a cor escolhida por uma pessoa passa a pintar o app de
  // quem visita.
  it("`.tem-acento` existe nos três contextos de tema", () => {
    expect(corpoDe(".tem-acento")).toMatch(/--acento:/);
    expect(
      corpoDe(':root:not([data-theme="light"]) .tem-acento', "@media (prefers-color-scheme: dark)")
    ).toMatch(/--acento:/);
    expect(corpoDe(':root[data-theme="dark"] .tem-acento')).toMatch(/--acento:/);
  });

  it("nenhum bloco de tema redefine `--acento` fora da classe", () => {
    for (const nome of ["automatico", "escolhido"]) {
      expect(
        blocos[nome],
        `o bloco ${nome} redefine --acento no :root — a cor de um vazaria para o app do outro`
      ).not.toMatch(/--acento:/);
    }
  });
});

describe("os ids da paleta", () => {
  it("são únicos", () => {
    expect(new Set(IDS_DA_PALETA).size).toBe(IDS_DA_PALETA.length);
  });

  // Id é o que vai para o banco e fica lá para sempre. Acento e espaço
  // dariam a mesma dor que o título já dá no CHECK.
  it("são estáveis: minúsculas, sem acento e sem espaço", () => {
    for (const id of IDS_DA_PALETA) expect(id).toMatch(/^[a-z]+$/);
  });

  it("toda cor tem nome em português e as duas variações", () => {
    for (const c of PALETA_PERFIL) {
      expect(c.nome, `${c.id} sem nome`).toBeTruthy();
      expect(c.claro, `${c.id} sem variação clara`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(c.escuro, `${c.id} sem variação escura`).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});

// ---------- a cor da moldura ----------
// Preto e Branco são cinza como TEXTO no tema em que o puro sumiria, mas
// na moldura são puros nos dois temas — o grafite do tema escuro parecia
// um preto desbotado. Quem guarda as duas metades da regra é este bloco.
describe("a cor da moldura", () => {
  const neutras = PALETA_PERFIL.filter((c) => c.moldura);

  it("só o Preto e o Branco têm cor própria de moldura", () => {
    expect(neutras.map((c) => c.id).sort()).toEqual(["branco", "preto"]);
  });

  it("a moldura delas é a cor pura, com o fio da cor oposta", () => {
    for (const c of neutras) {
      const estilo = estiloDeAcento(c.id);
      expect(estilo["--acento-moldura"]).toBe(c.moldura.cor);
      expect(estilo["--moldura-halo"]).toContain(c.moldura.contorno);
      // o fio só serve se destacar a moldura do fundo em que ela sumiria
      expect(contraste(c.moldura.cor, c.moldura.contorno)).toBeGreaterThanOrEqual(MINIMO_TEXTO);
    }
  });

  // ---------- a herança ----------
  // O contêiner da página também recebe este estilo (a cor do dono). Se
  // a cor de um avatar dentro dela não APAGASSE a variável, a moldura de
  // um amigo de Carmim sairia preta na página de quem escolheu Preto.
  it("as outras cores apagam a variável, em vez de herdar a de fora", () => {
    for (const c of PALETA_PERFIL.filter((x) => !x.moldura)) {
      const estilo = estiloDeAcento(c.id);
      expect(estilo["--acento-moldura"], c.id).toBe("initial");
      expect(estilo["--moldura-halo"], c.id).toBe("initial");
    }
  });

  // A Grade também fica de fora: em volta da grade e do piso do túnel, o
  // fio virava névoa cinza por cima da faixa inteira.
  it("o fio vale nas molduras de linha, e não nas que têm contorno próprio", () => {
    const regra = REGRAS.find((r) => /filter:\s*var\(--moldura-halo\)/.test(r.corpo));
    expect(regra, "a regra do fio sumiu do index.css").toBeTruthy();
    for (const propria of ["chama", "sombra", "orelhas", "pontilhada"])
      expect(regra.sel, `o fio não pode alcançar a ${propria}`).toContain(
        `:not([data-moldura="${propria}"])`
      );
  });
});

// ---------- a estante em preto e branco ----------
// Com Preto ou Branco, as cores de STATUS (abas, faixa do card, chip,
// "faltam", "em dia", nota, estrela, barra) viram a tinta do tema. Elas
// não são o acento — são regras fixas —, então quem liga a troca é a
// classe `acento-neutro` no contêiner. Este bloco guarda as duas pontas:
// a classe só nas neutras, e o CSS cobrindo TODO status.
describe("a estante em preto e branco", () => {
  it("só o Preto e o Branco ligam a estante sem cor", () => {
    for (const c of PALETA_PERFIL) {
      const esperada = c.neutra ? "tem-acento acento-neutro" : "tem-acento";
      expect(classeDeAcento(c.id), c.id).toBe(esperada);
    }
    expect(
      PALETA_PERFIL.filter((c) => c.neutra)
        .map((c) => c.id)
        .sort()
    ).toEqual(["branco", "preto"]);
  });

  it("sem cor escolhida, nem a classe do acento", () => {
    expect(classeDeAcento(null)).toBe("");
    expect(classeDeAcento("cor-que-nao-existe")).toBe("");
  });

  // Um status novo (ou uma regra nova de cor de status) que não ganhar a
  // versão sem cor aparece aqui, e não numa foto da estante colorida no
  // meio da preta e branca.
  const STATUS = ["lendo", "comecar", "finalizado", "em_pausa", "dropado"];
  const precisam = [
    ...[...STATUS, "favoritos"].map((st) => `.tab.active[data-tab="${st}"]`),
    ...STATUS.map((st) => `.card.st-${st}::before`),
    ...STATUS.map((st) => `.tile.st-${st}::before`),
    ...STATUS.map((st) => `.status-select.${st}`),
    ...STATUS.map((st) => `.status-static.${st}`),
    ...STATUS.map((st) => `.chip.on.c-${st}`),
    ...STATUS.map((st) => `.lc-status.${st}`),
    ".badge.behind",
    ".badge.uptodate",
    ".badge.rating",
    ".progress-fill",
    ".progress-fill.done",
    ".fav-btn.on .fav-ico",
    ".tile-fav.on .tile-fav-ico",
  ];
  it.each(precisam)("%s tem a versão sem cor", (sel) => {
    const regra = REGRAS.find((r) => r.sel === `.acento-neutro ${sel}`);
    expect(regra, `falta .acento-neutro ${sel} no index.css`).toBeTruthy();
    expect(regra.corpo).toMatch(/var\(--ink\)|rgba\(var\(--ink-rgb\)/);
  });

  // O vermelho de PERIGO não é cor de status: apagar e errar continuam
  // vermelhos na estante preta e branca.
  it("nenhuma regra sem cor mexe no vermelho de perigo", () => {
    const neutras = REGRAS.filter((r) => r.sel.startsWith(".acento-neutro "));
    expect(neutras.length).toBeGreaterThan(20);
    for (const r of neutras) expect(r.sel, r.sel).not.toMatch(/perigo|danger|erro/);
  });
});

// ---------- a sombra dos títulos ----------
// No Branco do tema escuro e no Preto do claro, o acento É a tinta. Um
// título de tinta com sombra de acento vira borrão nessas duas — então
// toda sombra de texto que usa o acento tem de passar pela
// `--sombra-titulo` (ou a `-grande`), que a estante sem cor troca por
// letra + vão do fundo + sombra cinza.
describe("a sombra dos títulos", () => {
  it("nas neutras, o acento de um dos temas É a tinta desse tema", () => {
    const preto = PALETA_PERFIL.find((c) => c.id === "preto");
    const branco = PALETA_PERFIL.find((c) => c.id === "branco");
    expect(preto.claro.toUpperCase()).toBe(token("claro", "ink").toUpperCase());
    expect(branco.escuro.toUpperCase()).toBe(token("escolhido", "ink").toUpperCase());
  });

  const FOLHAS = ["src/styles/index.css", "src/features/perfil/perfil.css"];
  it.each(FOLHAS)("%s: toda sombra de texto no acento passa pela --sombra-titulo", (folha) => {
    const texto = readFileSync(resolve(process.cwd(), folha), "utf8");
    const sombras = [...texto.matchAll(/text-shadow:[^;]*var\(--acento\)[^;]*;/g)].map((m) => m[0]);
    expect(sombras.length, `nenhuma sombra de título em ${folha}?`).toBeGreaterThan(0);
    for (const s of sombras)
      expect(s).toMatch(
        /^text-shadow:\s*var\(--sombra-titulo(-grande)?,\s*\d+px \d+px 0 var\(--acento\)\);$/
      );
  });

  // O vão da cor do fundo ENTRE a letra e a sombra é o que separa as
  // duas quando a sombra não tem matiz próprio; sem ele, o cinza caía
  // nos vãos da letra e o título voltava a borrar.
  it("a estante sem cor troca a sombra por vão do fundo + tinta rala", () => {
    const neutra = corpoDe(".acento-neutro");
    for (const nome of ["sombra-titulo", "sombra-titulo-grande"])
      expect(neutra).toMatch(
        new RegExp(
          `--${nome}:\\s*[\\d.]+px [\\d.]+px 0 var\\(--paper\\),\\s*[\\d.]+px [\\d.]+px 0 rgba\\(var\\(--ink-rgb\\)`
        )
      );
  });

  it("uma cor aninhada numa página sem cor apaga as duas variáveis", () => {
    const aninhada = corpoDe(".tem-acento:not(.acento-neutro)");
    expect(aninhada).toMatch(/--sombra-titulo:\s*initial/);
    expect(aninhada).toMatch(/--sombra-titulo-grande:\s*initial/);
  });
});

// ---------- todo contêiner de cor diz se ela é neutra ----------
// A segunda foto do dono ("continua assim") veio disto: a página do
// Perfil declarava a cor de novo, com `tem-acento` montado à mão e sem o
// `acento-neutro`. Dentro da estante sem cor, esse contêiner casava com
// `.tem-acento:not(.acento-neutro)` — a regra que apaga a sombra cinza
// para uma cor ANINHADA — e os títulos voltavam a borrar.
//
// A regra é uma só: quem declara cor usa `classeDeAcento`, que já diz as
// duas coisas. A única exceção é a bolinha dos chips de cor, que pinta a
// si mesma e não tem nada dentro.
describe("nenhum contêiner monta tem-acento à mão", () => {
  const fontes = [];
  const andar = (dir) => {
    for (const nome of readdirSync(dir)) {
      const cheio = join(dir, nome);
      if (statSync(cheio).isDirectory()) {
        if (nome !== "__tests__") andar(cheio);
      } else if (/\.(jsx|js)$/.test(nome) && !/\.test\./.test(nome)) fontes.push(cheio);
    }
  };
  andar(resolve(process.cwd(), "src"));

  it("todo `tem-acento` em código vem da classeDeAcento", () => {
    const amao = [];
    for (const arquivo of fontes) {
      // a fonte da regra é a própria paletaPerfil.js
      if (arquivo.endsWith("paletaPerfil.js")) continue;
      // comentário de bloco (inclusive o {/* */} do JSX) sai inteiro,
      // trocado por linhas vazias para a numeração não andar
      readFileSync(arquivo, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ""))
        .split("\n")
        .forEach((linha, i) => {
          const t = linha.trim();
          if (t.startsWith("//")) return;
          for (const m of linha.matchAll(/(["'`])[^"'`\n]*\btem-acento\b[^"'`\n]*\1/g)) {
            if (m[0].includes("chip-bolinha tem-acento")) continue;
            amao.push(`${arquivo.slice(process.cwd().length + 1)}:${i + 1}  ${t}`);
          }
        });
    }
    expect(amao, "use classeDeAcento(id) no lugar de montar a classe").toEqual([]);
  });
});
