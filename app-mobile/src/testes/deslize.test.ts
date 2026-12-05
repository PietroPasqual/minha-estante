import {
  ALCANCE_MAXIMO,
  LIMIAR_MINIMO,
  RESISTENCIA_SEM_ACAO,
  avancaPelaDireita,
  deslocamento,
  destinoPelaEsquerda,
  ladoAoSoltar,
  limiarDo,
  pegaODeslize,
} from "@/nucleo/deslize";
import { avisoDaMudanca } from "@/recursos/estante/avisoDoAvanco";

// ---------- as regras do deslize (Passo 16w, ADR 0072) ----------
// O componente só mede o dedo; o que conta como deslize, até onde ele
// precisa ir e o que cada lado faz com a obra moram aqui.

const OS_DOIS = { direita: true, esquerda: true };
const SO_A_DIREITA = { direita: true, esquerda: false };

describe("o limiar", () => {
  it("é 30% da largura do cartão", () => {
    expect(limiarDo(400)).toBe(120);
  });

  it("nunca fica abaixo de 72, nem num cartão estreito ou ainda sem medida", () => {
    expect(limiarDo(100)).toBe(LIMIAR_MINIMO);
    expect(limiarDo(0)).toBe(LIMIAR_MINIMO);
  });
});

describe("quando o cartão pega o gesto", () => {
  it("o dedo parado ainda é toque: abrir e segurar continuam valendo", () => {
    expect(pegaODeslize(12, 0, OS_DOIS)).toBe(false);
    expect(pegaODeslize(13, 0, OS_DOIS)).toBe(true);
    expect(pegaODeslize(-13, 0, OS_DOIS)).toBe(true);
  });

  // A rolagem da lista nunca é reta: sem a folga, toda passada de dedo
  // viraria deslize.
  it("de lado só quando anda bem mais na horizontal que na vertical", () => {
    expect(pegaODeslize(30, 20, OS_DOIS)).toBe(false);
    expect(pegaODeslize(30, 19, OS_DOIS)).toBe(true);
    expect(pegaODeslize(10, 80, OS_DOIS)).toBe(false);
  });

  it("para o lado sem ação, fica com a lista", () => {
    expect(pegaODeslize(-60, 0, SO_A_DIREITA)).toBe(false);
    expect(pegaODeslize(60, 0, SO_A_DIREITA)).toBe(true);
    expect(pegaODeslize(60, 0, { direita: false, esquerda: false })).toBe(false);
  });
});

describe("onde o cartão fica", () => {
  it("segue o dedo", () => {
    expect(deslocamento(80, 400, OS_DOIS)).toBe(80);
    expect(deslocamento(-80, 400, OS_DOIS)).toBe(-80);
    expect(deslocamento(0, 400, OS_DOIS)).toBe(0);
  });

  it("não sai inteiro da tela: o rótulo de trás continua à vista", () => {
    expect(deslocamento(390, 400, OS_DOIS)).toBe(400 * ALCANCE_MAXIMO);
    expect(deslocamento(-390, 400, OS_DOIS)).toBe(-400 * ALCANCE_MAXIMO);
  });

  it("antes de medir a largura, não tem teto", () => {
    expect(deslocamento(390, 0, OS_DOIS)).toBe(390);
  });

  it("puxa duro para o lado que não tem ação", () => {
    expect(deslocamento(-100, 400, SO_A_DIREITA)).toBeCloseTo(-100 * RESISTENCIA_SEM_ACAO);
  });
});

describe("ao soltar", () => {
  it("além do limiar, vale o lado em que o cartão está", () => {
    expect(ladoAoSoltar(72, 0, 72, OS_DOIS)).toBe("direita");
    expect(ladoAoSoltar(-72, 0, 72, OS_DOIS)).toBe("esquerda");
  });

  it("aquém do limiar e devagar, não vale nada", () => {
    expect(ladoAoSoltar(71, 0.2, 72, OS_DOIS)).toBeNull();
    expect(ladoAoSoltar(0, 5, 72, OS_DOIS)).toBeNull();
  });

  it("o peteleco rápido vale antes do limiar", () => {
    expect(ladoAoSoltar(48, 0.9, 120, OS_DOIS)).toBe("direita");
    expect(ladoAoSoltar(-48, -0.9, 120, OS_DOIS)).toBe("esquerda");
  });

  it("o peteleco precisa de distância e de velocidade", () => {
    expect(ladoAoSoltar(47, 3, 120, OS_DOIS)).toBeNull();
    expect(ladoAoSoltar(60, 0.89, 120, OS_DOIS)).toBeNull();
  });

  // Puxou e voltou o dedo: desistiu, mesmo rápido.
  it("o dedo voltando não vale como peteleco", () => {
    expect(ladoAoSoltar(60, -2, 120, OS_DOIS)).toBeNull();
  });

  it("o lado sem ação nunca vale", () => {
    expect(ladoAoSoltar(-200, -3, 72, SO_A_DIREITA)).toBeNull();
  });
});

describe("o que cada lado faz com a obra", () => {
  const obra = (status: string) => ({
    name: "Berserk",
    tipo: "manga",
    status,
    chapter: 10,
    lastChapter: null,
  });

  it("a direita avança, menos na finalizada (o Reler continua botão)", () => {
    expect(avancaPelaDireita(obra("lendo"))).toBe(true);
    expect(avancaPelaDireita(obra("comecar"))).toBe(true);
    expect(avancaPelaDireita(obra("em_pausa"))).toBe(true);
    expect(avancaPelaDireita(obra("dropado"))).toBe(true);
    expect(avancaPelaDireita(obra("finalizado"))).toBe(false);
  });

  it("a esquerda pausa quem lê e devolve à leitura o resto, menos a finalizada", () => {
    expect(destinoPelaEsquerda(obra("lendo"))).toBe("em_pausa");
    expect(destinoPelaEsquerda(obra("em_pausa"))).toBe("lendo");
    expect(destinoPelaEsquerda(obra("comecar"))).toBe("lendo");
    expect(destinoPelaEsquerda(obra("dropado"))).toBe("lendo");
    expect(destinoPelaEsquerda(obra("finalizado"))).toBeNull();
  });
});

describe("o aviso do deslize", () => {
  const BERSERK = { id: "o1", name: "Berserk", status: "lendo" as const };

  it("diz para onde a obra foi, e o Desfazer devolve o status de antes", () => {
    expect(avisoDaMudanca(BERSERK, "Em pausa", { feitas: 1, barradas: 0, voltas: [] })).toEqual({
      texto: '"Berserk" foi para Em pausa.',
      voltas: [{ id: "o1", volta: { status: "lendo" } }],
    });
  });

  it("a volta que a gravação trouxe vale mais que a de status", () => {
    const voltas = [{ id: "o1", volta: { status: "lendo", chapter: 10 } }];
    expect(avisoDaMudanca(BERSERK, "Finalizado", { feitas: 1, barradas: 0, voltas })).toEqual({
      texto: '"Berserk" foi para Finalizado.',
      voltas,
    });
  });

  it("a obra que não mudou diz o porquê, sem Desfazer", () => {
    expect(avisoDaMudanca(BERSERK, "Lendo", { feitas: 0, barradas: 1, voltas: [] })).toEqual({
      texto: "A obra chegou ao fim — use Reler para começar de novo.",
    });
  });
});
