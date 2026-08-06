import { describe, it, expect } from "vitest";
import { limpar, cortar, resumo } from "./sinopse";

describe("limpar: entrada estranha não derruba nada", () => {
  it("devolve string vazia para o que não é texto", () => {
    expect(limpar(null)).toBe("");
    expect(limpar(undefined)).toBe("");
    expect(limpar("")).toBe("");
    expect(limpar(123)).toBe("");
    expect(limpar({ description: "oi" })).toBe("");
  });

  it("deixa texto limpo como está", () => {
    expect(limpar("Um garoto vira caçador de demônios.")).toBe(
      "Um garoto vira caçador de demônios."
    );
  });
});

describe("limpar: HTML do AniList", () => {
  it("troca <br> por quebra de linha", () => {
    expect(limpar("Primeira linha.<br>Segunda linha.")).toBe("Primeira linha.\nSegunda linha.");
    expect(limpar("Um.<br />Dois.<BR/>Três.")).toBe("Um.\nDois.\nTrês.");
  });

  it("tira as tags de ênfase sem comer o texto", () => {
    expect(limpar("<i>Nota:</i> o autor é <b>Tatsuki Fujimoto</b>.")).toBe(
      "Nota: o autor é Tatsuki Fujimoto."
    );
  });

  it("separa parágrafo em </p>", () => {
    expect(limpar("<p>Um.</p><p>Dois.</p>")).toBe("Um.\n\nDois.");
  });

  it("decodifica entidade nomeada e numérica", () => {
    expect(limpar("Tom &amp; Jerry")).toBe("Tom & Jerry");
    expect(limpar("o &#039;herói&#039;")).toBe("o 'herói'");
    expect(limpar("caf&#xe9;")).toBe("café");
    expect(limpar("a&nbsp;b")).toBe("a b");
  });

  it("entidade que não conhece fica como veio, sem quebrar o resto", () => {
    expect(limpar("x &naoexiste; y &amp; z")).toBe("x &naoexiste; y & z");
    expect(limpar("&#999999999;")).toBe("&#999999999;");
  });

  // A ordem importa: se decodificasse antes de tirar as tags, este
  // texto viraria uma tag <script> de verdade e sairia inteiro.
  it("não recria tag a partir de entidade escapada", () => {
    expect(limpar("&lt;script&gt;alert(1)&lt;/script&gt;")).toBe("<script>alert(1)</script>");
    expect(limpar("<script>alert(1)</script>")).toBe("alert(1)");
  });
});

describe("limpar: spoiler do AniList some inteiro", () => {
  it("apaga o conteúdo, não só a marcação", () => {
    const t = limpar("Ele parte em viagem. ~!No fim, o irmão morre.!~ Baseado no mangá.");
    expect(t).not.toContain("morre");
    expect(t).not.toContain("~!");
    expect(t).toBe("Ele parte em viagem. Baseado no mangá.");
  });

  it("pega spoiler com quebra de linha dentro e mais de um bloco", () => {
    const t = limpar("A. ~!segredo\nem duas linhas!~ B. ~!outro!~ C.");
    expect(t).toBe("A. B. C.");
  });
});

describe("limpar: Markdown do MangaDex", () => {
  it("guarda o texto do link e joga a url fora", () => {
    expect(limpar("Leia em [Shonen Jump](https://exemplo.com/algo) agora.")).toBe(
      "Leia em Shonen Jump agora."
    );
  });

  it("tira asterisco de negrito e itálico", () => {
    expect(limpar("**Aviso:** contém _violência_ e *sangue*.")).toBe(
      "Aviso: contém violência e sangue."
    );
  });

  it("corta o rodapé depois da linha de hífens", () => {
    const bruto =
      "Denji sonha com uma vida simples.\n\n---\n\n**Links:** https://exemplo.com\nTítulo em japonês: チェンソーマン";
    expect(limpar(bruto)).toBe("Denji sonha com uma vida simples.");
  });

  it("hífen no meio da frase não corta nada", () => {
    expect(limpar("Uma história pós-apocalíptica - e triste.")).toBe(
      "Uma história pós-apocalíptica - e triste."
    );
  });

  it("url solta que sobrou vira nada", () => {
    expect(limpar("Fonte: https://mangadex.org/title/abc no ar.")).toBe("Fonte: no ar.");
  });
});

describe("limpar: espaço em excesso", () => {
  it("junta espaço repetido e limita linha em branco", () => {
    expect(limpar("  a    b  \n\n\n\n  c  ")).toBe("a b\n\nc");
  });
});

describe("cortar", () => {
  it("não mexe no que já cabe", () => {
    expect(cortar("curto", 20)).toBe("curto");
    expect(cortar("com exatamente vinte", 20)).toBe("com exatamente vinte");
  });

  it("corta na palavra inteira e marca com reticência", () => {
    const t = cortar(
      "Denji é um caçador de demônios endividado que vive com um cão-motosserra",
      30
    );
    expect(t).toBe("Denji é um caçador de demônios…");
    expect(t.length).toBeLessThanOrEqual(31);
  });

  it("não deixa pontuação solta antes da reticência", () => {
    expect(cortar("Ele parte em viagem, e depois volta", 21)).toBe("Ele parte em viagem…");
  });

  it("palavra única maior que o limite corta no seco", () => {
    expect(cortar("Supercalifragilisticexpialidocious", 10)).toBe("Supercalif…");
  });

  it("entrada vazia ou limite zero devolve vazio", () => {
    expect(cortar("", 10)).toBe("");
    expect(cortar(null, 10)).toBe("");
    expect(cortar("alguma coisa", 0)).toBe("");
  });
});

describe("resumo: o que a lista de sugestões mostra", () => {
  it("limpa, tira as quebras e encurta numa linha só", () => {
    const bruto = "<i>Ação.</i><br>Denji quer uma vida normal.<br><br>~!Ele morre.!~";
    const r = resumo(bruto, 40);
    expect(r).toBe("Ação. Denji quer uma vida normal.");
    expect(r).not.toContain("\n");
    expect(r).not.toContain("morre");
  });

  it("texto longo sai com reticência e sem quebra", () => {
    const bruto = "<p>Primeiro parágrafo bem comprido sobre a obra.</p><p>Segundo parágrafo.</p>";
    const r = resumo(bruto, 30);
    expect(r).not.toContain("\n");
    expect(r.endsWith("…")).toBe(true);
  });

  it("sinopse ausente não vira 'undefined' na tela", () => {
    expect(resumo(null)).toBe("");
    expect(resumo(undefined)).toBe("");
  });
});
