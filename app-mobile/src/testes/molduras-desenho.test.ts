import { ARTES } from "@/recursos/molduras/pacote";
import {
  VIVAS_EM_CANVAS,
  chaveDaArte,
  htmlDaMoldura,
  variaveisDaMoldura,
} from "@/recursos/molduras/desenho";

// ---------- a moldura do site, sem aparelho (Passo 16m, ADR 0067) ----------
const CORES = {
  ink: "#181410",
  surface: "#FFFFFF",
  gold: "#F0A521",
  purple: "#6B3FA0",
  red: "#D3372B",
};

describe("qual arte", () => {
  it("o id do site que o pacote tem; o resto fica sem moldura", () => {
    expect(chaveDaArte("chama")).toBe("chama");
    expect(chaveDaArte("anel-duplo")).toBe("anel-duplo");
    for (const id of [null, undefined, "", "moldura-do-futuro", "toString", "__proto__"]) {
      expect(chaveDaArte(id)).toBeNull();
    }
    for (const id of Object.keys(ARTES)) expect(chaveDaArte(id)).toBe(id);
  });

  it("só a Chama e a Sombra são canvas quando vivas", () => {
    expect([...VIVAS_EM_CANVAS]).toEqual(["chama", "sombra"]);
  });
});

describe("as variáveis do CSS do site", () => {
  it("sem cor escolhida, o vermelho do app; o resto vem do tema", () => {
    expect(variaveisDaMoldura({ tema: "claro", cores: CORES })).toEqual({
      "--ink": "#181410",
      "--surface": "#FFFFFF",
      "--gold": "#F0A521",
      "--purple": "#6B3FA0",
      "--acento": "#D3372B",
    });
  });

  it("a cor do perfil na variação do tema de quem olha; a da moldura vence", () => {
    expect(
      variaveisDaMoldura({ tema: "claro", cores: CORES, corDestaque: "oceano" })["--acento"]
    ).toBe("#156384");
    expect(
      variaveisDaMoldura({ tema: "escuro", cores: CORES, corDestaque: "oceano" })["--acento"]
    ).toBe("#2094C5");
    expect(
      variaveisDaMoldura({
        tema: "escuro",
        cores: CORES,
        corDestaque: "oceano",
        corDaMoldura: "carmim",
      })["--acento"]
    ).toBe("#E25E50");
    // id que o app não conhece cai na cor do perfil, e depois no vermelho
    expect(
      variaveisDaMoldura({
        tema: "claro",
        cores: CORES,
        corDaMoldura: "neon",
        corDestaque: "jade",
      })["--acento"]
    ).toBe("#10655A");
  });

  it("o Preto e o Branco são puros na moldura, com o fio da cor oposta", () => {
    const v = variaveisDaMoldura({ tema: "escuro", cores: CORES, corDaMoldura: "preto" });
    expect(v["--acento-moldura"]).toBe("#0B0907");
    expect(v["--moldura-halo"]).toContain("#F1EADC");
    expect(
      variaveisDaMoldura({ tema: "claro", cores: CORES, corDestaque: "anil" })
    ).not.toHaveProperty("--acento-moldura");
  });

  it("o que não é cor não entra no CSS", () => {
    const v = variaveisDaMoldura({
      tema: "claro",
      cores: { ...CORES, ink: "red;}body{display:none", gold: "" },
    });
    expect(v).not.toHaveProperty("--ink");
    expect(v).not.toHaveProperty("--gold");
  });
});

describe("o HTML da WebView", () => {
  const base = { arte: "QUJD", id: "anel", variaveis: { "--acento": "#D3372B" } };

  it("não deixa a página pedir nada de fora, e põe as cores no :root", () => {
    const html = htmlDaMoldura({ ...base, animar: true });
    expect(html).toContain("default-src 'none'");
    expect(html).not.toContain("unsafe-eval");
    expect(html).toContain(":root{--acento:#D3372B}");
    expect(html).toContain("function abrirLzma");
    expect(html).toContain('abrir("QUJD")');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it("parada, o relógio do SVG fica no zero; viva, ele anda em passos", () => {
    expect(htmlDaMoldura({ ...base, animar: false })).toContain("svg.setCurrentTime(0)");
    // viva: o script adianta o relógio, 12 passos por segundo com
    // feTurbulence e 30 sem (Passo 16r)
    const viva = htmlDaMoldura({ ...base, animar: true });
    expect(viva).toContain('svg.querySelector("feTurbulence") ? 1000 / 12 : 1000 / 30');
    expect(viva).toContain("requestAnimationFrame(andar)");
    // o primeiro passo vem antes do primeiro quadro (Passo 16w)
    const primeiro = viva.indexOf("mover(0);\n      svg.setCurrentTime(0);");
    expect(primeiro).toBeGreaterThan(0);
    expect(primeiro).toBeLessThan(viva.indexOf("requestAnimationFrame(andar)"));
  });

  // No Android, o que está num animateTransform some: o script escreve os
  // movimentos ele mesmo, na viva e na parada (Passo 16s).
  it("os movimentos são do script, na viva e na parada", () => {
    const viva = htmlDaMoldura({ ...base, animar: true });
    const parada = htmlDaMoldura({ ...base, animar: false });
    for (const html of [viva, parada]) {
      expect(html).toContain("var mover = prepararMovimentos(svg);");
      expect(html).toContain('querySelectorAll("animateTransform, animateMotion")');
    }
    expect(viva).toContain("mover((q * passo) / 1000)");
    expect(parada).toContain("mover(0)");
  });

  it("a Chama viva é o fogo em canvas; sem o fogo lido, o SVG dela", () => {
    const viva = htmlDaMoldura({ ...base, id: "chama", animar: true, fogo: "RU9H" });
    expect(viva).toContain('abrir("RU9H")');
    expect(viva).toContain('window.molduraViva(c, "chama")');
    expect(viva).not.toContain('abrir("QUJD")');
    const semFogo = htmlDaMoldura({ ...base, id: "chama", animar: true });
    expect(semFogo).toContain('abrir("QUJD")');
    // parada, nem lê o fogo
    expect(htmlDaMoldura({ ...base, id: "chama", animar: false, fogo: "RU9H" })).not.toContain(
      "RU9H"
    );
  });

  it("só aceita base64: nada vindo de fora vira código", () => {
    expect(() => htmlDaMoldura({ ...base, arte: '");alert(1);("', animar: false })).toThrow(
      /base64/
    );
    expect(() => htmlDaMoldura({ ...base, id: "chama", animar: true, fogo: "</script>" })).toThrow(
      /base64/
    );
  });
});
