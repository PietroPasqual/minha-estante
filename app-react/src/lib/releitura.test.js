import { describe, it, expect } from "vitest";
import {
  datasDeReleitura,
  vezesRelida,
  leituraAtual,
  ordinal,
  seloDeReleitura,
  chegouAoFim,
  completarProgresso,
  carimbarFim,
  limitarAoTotal,
  avisoDeTeto,
  capTravado,
  inicioDaPrimeira,
  reler,
  linhasDeLeitura,
  totaisDeReleitura,
  maisRelidas,
} from "./releitura";

const obra = (extra = {}) => ({
  id: "1",
  name: "Friends",
  status: "lendo",
  chapter: 100,
  last_chapter: 228,
  releituras: [],
  created_at: "2025-01-10T12:00:00.000Z",
  ...extra,
});

// Quem não rodou o releituras.sql tem obras SEM esse campo, e o app
// precisa continuar de pé. Nada aqui pode estourar.
describe("datasDeReleitura aguenta a coluna não existir", () => {
  it("campo ausente, nulo ou de outro tipo vira lista vazia", () => {
    expect(datasDeReleitura({})).toEqual([]);
    expect(datasDeReleitura({ releituras: null })).toEqual([]);
    expect(datasDeReleitura({ releituras: 2 })).toEqual([]);
    expect(datasDeReleitura({ releituras: "duas" })).toEqual([]);
    expect(datasDeReleitura(null)).toEqual([]);
    expect(datasDeReleitura(undefined)).toEqual([]);
  });

  // O cache local (`cache:obras:<user_id>`) pode ser de uma versão
  // anterior; o CHECK do banco não alcança o navegador.
  it("joga fora o que não for texto, em vez de virar 'Invalid Date' na tela", () => {
    expect(
      datasDeReleitura({ releituras: ["2026-01-01T00:00:00Z", 3, null, "  ", { a: 1 }] })
    ).toEqual(["2026-01-01T00:00:00Z"]);
  });
});

describe("em que leitura a obra está", () => {
  it("sem releitura nenhuma, é a primeira", () => {
    expect(vezesRelida(obra())).toBe(0);
    expect(leituraAtual(obra())).toBe(1);
  });

  it("uma releitura põe a obra na segunda leitura", () => {
    const o = obra({ releituras: ["2026-01-01T00:00:00Z"] });
    expect(vezesRelida(o)).toBe(1);
    expect(leituraAtual(o)).toBe(2);
  });

  it("ordinal não tem irregularidade em português", () => {
    expect(ordinal(1)).toBe("1ª");
    expect(ordinal(2)).toBe("2ª");
    expect(ordinal(11)).toBe("11ª");
    expect(ordinal(0)).toBe("1ª");
    expect(ordinal(NaN)).toBe("1ª");
  });
});

// Um "1ª vez" em toda obra da estante seria ruído: o que interessa é o
// que destoa.
describe("o selo do card", () => {
  it("não aparece na primeira leitura", () => {
    expect(seloDeReleitura(obra())).toBe(null);
    expect(seloDeReleitura({})).toBe(null);
  });

  it("aparece a partir da segunda", () => {
    expect(seloDeReleitura(obra({ releituras: ["a"] }))).toBe("2ª vez");
    expect(seloDeReleitura(obra({ releituras: ["a", "b", "c"] }))).toBe("4ª vez");
  });
});

describe("chegouAoFim: quando a obra finaliza sozinha", () => {
  it("bater no último dispara", () => {
    expect(chegouAoFim(obra({ chapter: 227 }), 228)).toBe(true);
  });

  it("passar do último também", () => {
    expect(chegouAoFim(obra({ chapter: 227 }), 300)).toBe(true);
  });

  it("no meio do caminho, não", () => {
    expect(chegouAoFim(obra({ chapter: 100 }), 101)).toBe(false);
  });

  // Sem esta guarda, clicar no + de uma obra parada em 228/228 mostraria
  // o aviso "finalizada!" de novo a cada toque.
  it("quem já estava no fim não 'termina' de novo", () => {
    expect(chegouAoFim(obra({ chapter: 228 }), 228)).toBe(false);
    expect(chegouAoFim(obra({ chapter: 230 }), 231)).toBe(false);
  });

  it("obra já finalizada nunca dispara", () => {
    expect(chegouAoFim(obra({ chapter: 227, status: "finalizado" }), 228)).toBe(false);
  });

  // A maioria dos manhwas em lançamento não tem total conhecido — não
  // há fim para bater, e inventar um seria pior que não finalizar.
  it("sem total conhecido, nunca finaliza sozinha", () => {
    expect(chegouAoFim(obra({ last_chapter: null }), 999)).toBe(false);
    expect(chegouAoFim(obra({ last_chapter: 0 }), 999)).toBe(false);
    expect(chegouAoFim(obra({ last_chapter: undefined }), 999)).toBe(false);
  });

  it("valor sem sentido não dispara", () => {
    expect(chegouAoFim(obra({ chapter: 1 }), NaN)).toBe(false);
    expect(chegouAoFim(null, 5)).toBe(false);
  });

  // Em filme o total é a DURAÇÃO em minutos — o mesmo caminho serve.
  it("filme finaliza ao chegar na duração", () => {
    const f = obra({ name: "Interestelar", chapter: 160, last_chapter: 169 });
    expect(chegouAoFim(f, 169)).toBe(true);
  });
});

describe("capTravado", () => {
  it("finalizada trava", () => {
    expect(capTravado(obra({ status: "finalizado" }))).toBe(true);
  });

  // A saída é a de sempre: tirar do "Finalizado" destrava. A trava olha
  // para o status, não para como a obra chegou nele.
  it("qualquer outro status é livre", () => {
    expect(capTravado(obra({ status: "lendo" }))).toBe(false);
    expect(capTravado(obra({ status: "em_pausa" }))).toBe(false);
    expect(capTravado(obra({ status: "comecar" }))).toBe(false);
    expect(capTravado(null)).toBe(false);
  });
});

describe("reler: o recomeço", () => {
  const quando = new Date("2026-08-06T02:15:00.000Z");

  it("zera o capítulo, volta para Lendo e guarda a data", () => {
    expect(reler(obra({ status: "finalizado", chapter: 228 }), quando)).toEqual({
      chapter: 0,
      status: "lendo",
      releituras: ["2026-08-06T02:15:00.000Z"],
    });
  });

  it("a data nova entra no fim, sem apagar as anteriores", () => {
    const o = obra({ releituras: ["2025-01-01T00:00:00.000Z"] });
    expect(reler(o, quando).releituras).toEqual([
      "2025-01-01T00:00:00.000Z",
      "2026-08-06T02:15:00.000Z",
    ]);
  });

  // Numa obra que começa no capítulo 5, zerar para 5 diria "já li o 5",
  // e zerar para 0 faria o + levar ao capítulo 1, que não existe.
  it("obra que não começa no 1 volta para antes do primeiro", () => {
    expect(reler(obra({ first_chapter: 5 }), quando).chapter).toBe(4);
  });

  it("sem capítulo inicial, volta para zero", () => {
    expect(reler(obra({ first_chapter: null }), quando).chapter).toBe(0);
    expect(reler(obra({ first_chapter: 1 }), quando).chapter).toBe(0);
  });

  it("data inválida vira agora, em vez de gravar 'Invalid Date'", () => {
    const r = reler(obra(), "não é data");
    expect(r.releituras).toHaveLength(1);
    expect(isNaN(new Date(r.releituras[0]).getTime())).toBe(false);
  });

  // O mesmo teto do CHECK do banco. Bater nele é clique preso, não uso —
  // e é melhor parar de contar do que a gravação ser recusada e a obra
  // não voltar para "Lendo".
  it("para de crescer em 100, do jeito que o banco exige", () => {
    const cheia = obra({
      releituras: Array.from({ length: 100 }, (_, i) => `2020-01-01T00:00:0${i % 10}.000Z`),
    });
    const r = reler(cheia, quando);
    expect(r.releituras).toHaveLength(100);
    expect(r.releituras[99]).toBe("2026-08-06T02:15:00.000Z");
  });
});

describe("linhasDeLeitura: o que o histórico mostra", () => {
  it("só a primeira, quando nunca releu", () => {
    expect(linhasDeLeitura(obra())).toEqual([
      {
        n: 1,
        rotulo: "1ª leitura",
        quando: "2025-01-10T12:00:00.000Z",
        exato: true,
        terminou: null,
      },
    ]);
  });

  it("a mais recente primeiro, como o resto do histórico", () => {
    const o = obra({ releituras: ["2025-06-01T00:00:00Z", "2026-08-06T00:00:00Z"] });
    expect(linhasDeLeitura(o)).toEqual([
      { n: 3, rotulo: "3ª leitura", quando: "2026-08-06T00:00:00Z", exato: true, terminou: null },
      { n: 2, rotulo: "2ª leitura", quando: "2025-06-01T00:00:00Z", exato: true, terminou: null },
      {
        n: 1,
        rotulo: "1ª leitura",
        quando: "2025-01-10T12:00:00.000Z",
        exato: true,
        terminou: null,
      },
    ]);
  });

  // Obra ainda não sincronizada não tem created_at. A leitura existiu de
  // qualquer jeito — a linha aparece sem data em vez de sumir.
  it("sem created_at, a primeira linha fica sem data em vez de sumir", () => {
    expect(linhasDeLeitura({ created_at: undefined })).toEqual([
      { n: 1, rotulo: "1ª leitura", quando: null, exato: true, terminou: null },
    ]);
  });
});

describe("os totais do perfil", () => {
  const estante = [
    obra({ id: "a", releituras: ["x", "y", "z"], name: "Berserk" }),
    obra({ id: "b", releituras: ["x"], name: "Friends" }),
    obra({ id: "c", releituras: [] }),
    obra({ id: "d" }), // sem a coluna
  ];

  // "Quantas vezes eu reli" e "quantas obras eu reli" são perguntas
  // diferentes, e a tela mostra as duas.
  it("conta as vezes e as obras separadamente", () => {
    expect(totaisDeReleitura(estante)).toEqual({ vezes: 4, obras: 2 });
  });

  it("estante vazia não estoura", () => {
    expect(totaisDeReleitura([])).toEqual({ vezes: 0, obras: 0 });
    expect(totaisDeReleitura(null)).toEqual({ vezes: 0, obras: 0 });
  });

  it("a mais relida vem na frente", () => {
    const top = maisRelidas(estante);
    expect(top.map((x) => [x.obra.name, x.vezes])).toEqual([
      ["Berserk", 3],
      ["Friends", 1],
    ]);
  });

  it("empate desempata pelo nome, para a lista não dançar a cada carga", () => {
    const top = maisRelidas([
      obra({ name: "Zelda", releituras: ["x"] }),
      obra({ name: "Akira", releituras: ["x"] }),
    ]);
    expect(top.map((x) => x.obra.name)).toEqual(["Akira", "Zelda"]);
  });
});

// ---------- A palavra certa para cada mídia ----------
// "3ª leitura" num dorama é o mesmo erro que "cap." num anime. Em mangá
// e livro o substantivo existe; nos outros o que serve é "3ª vez", que é
// o que o selo do card já diz.
describe("linhasDeLeitura fala a língua do tipo", () => {
  const comDuas = (tipo) => linhasDeLeitura(obra({ tipo, releituras: ["2026-01-01T00:00:00Z"] }));

  it("mangá e livro dizem 'leitura'", () => {
    expect(comDuas("manga").map((l) => l.rotulo)).toEqual(["2ª leitura", "1ª leitura"]);
    expect(comDuas("livro").map((l) => l.rotulo)).toEqual(["2ª leitura", "1ª leitura"]);
  });

  it("série, dorama, anime e filme dizem 'vez'", () => {
    for (const t of ["serie", "dorama", "anime", "filme"]) {
      expect(comDuas(t).map((l) => l.rotulo)).toEqual(["2ª vez", "1ª vez"]);
    }
  });

  it("obra sem tipo cai em mangá, que é o default da coluna", () => {
    expect(comDuas(undefined).map((l) => l.rotulo)).toEqual(["2ª leitura", "1ª leitura"]);
  });
});

// ---------- A porta única para data de leitura ----------
// O `created_at` é a data do REGISTRO, não da leitura, e erra em dois
// casos reais. Estes testes existem por causa deles.
describe("inicioDaPrimeira concilia as duas fontes", () => {
  it("sem nada além do created_at, é ele mesmo", () => {
    expect(inicioDaPrimeira(obra())).toEqual({
      quando: "2025-01-10T12:00:00.000Z",
      exato: true,
    });
  });

  // RESTAURAR BACKUP: o arquivo não leva o `created_at` (está em
  // CAMPOS_INTERNOS do backupService) mas leva o `releituras`. Ao
  // restaurar, as releituras voltam com as datas reais e o created_at
  // vira hoje — e a 1ª leitura aparecia DEPOIS da segunda.
  it("releitura anterior ao created_at puxa a primeira para trás", () => {
    const restaurada = obra({
      created_at: "2026-08-06T00:00:00.000Z",
      releituras: ["2025-03-01T00:00:00.000Z"],
    });
    // `exato: false` porque a releitura é um TETO, não o início: sabe-se
    // que começou antes dela, não que começou nela.
    expect(inicioDaPrimeira(restaurada)).toEqual({
      quando: "2025-03-01T00:00:00.000Z",
      exato: false,
    });
  });

  // Antes a 1ª leitura aparecia com data de 2026 embaixo de uma 2ª de
  // 2025. Agora as duas ficam no mesmo instante e a de baixo é marcada
  // como teto — a tela escreve "começou antes de", que é o que se sabe.
  it("a 1ª leitura para de aparecer DEPOIS da segunda", () => {
    const restaurada = obra({
      created_at: "2026-08-06T00:00:00.000Z",
      releituras: ["2025-03-01T00:00:00.000Z"],
    });
    const linhas = linhasDeLeitura(restaurada);
    const t = (l) => new Date(l.quando).getTime();
    expect(t(linhas[0])).toBeGreaterThanOrEqual(t(linhas[1]));
    expect(linhas[1].exato).toBe(false);
  });

  // OBRA CRIADA OFFLINE: `created_at` é `default now()` do SERVIDOR.
  // Adicionar na sexta sem rede e sincronizar na segunda fazia a 1ª
  // leitura começar na segunda. A leitura registrada denuncia.
  it("leitura registrada antes do created_at também puxa para trás", () => {
    const o = obra({ created_at: "2026-01-05T00:00:00.000Z" });
    const leituras = [
      { delta: 3, created_at: "2026-01-02T09:00:00.000Z" },
      { delta: 5, created_at: "2026-01-06T09:00:00.000Z" },
    ];
    expect(inicioDaPrimeira(o, leituras)).toEqual({
      quando: "2026-01-02T09:00:00.000Z",
      exato: false,
    });
  });

  it("pega a MENOR entre as três fontes", () => {
    const o = obra({
      created_at: "2026-01-05T00:00:00.000Z",
      releituras: ["2024-06-01T00:00:00.000Z"],
    });
    const leituras = [{ delta: 1, created_at: "2025-01-01T00:00:00.000Z" }];
    expect(inicioDaPrimeira(o, leituras)).toEqual({
      quando: "2024-06-01T00:00:00.000Z",
      exato: false,
    });
  });

  it("data inválida em qualquer fonte é ignorada, não estoura", () => {
    const o = obra({ created_at: "não é data", releituras: ["nem isto"] });
    expect(inicioDaPrimeira(o, [{ created_at: "2025-05-05T00:00:00.000Z" }])).toEqual({
      quando: "2025-05-05T00:00:00.000Z",
      exato: false,
    });
  });

  // Obra ainda não sincronizada não tem data nenhuma. A linha aparece
  // sem data em vez de sumir — some-la seria mentir mais do que não
  // saber quando foi.
  it("sem fonte nenhuma devolve null, e a linha continua existindo", () => {
    expect(inicioDaPrimeira({})).toBe(null);
    expect(inicioDaPrimeira(null)).toBe(null);
    expect(linhasDeLeitura({})).toEqual([
      { n: 1, rotulo: "1ª leitura", quando: null, exato: true, terminou: null },
    ]);
  });

  it("leituras ausente ou capenga não atrapalha", () => {
    const esperado = { quando: "2025-01-10T12:00:00.000Z", exato: true };
    expect(inicioDaPrimeira(obra(), null)).toEqual(esperado);
    expect(inicioDaPrimeira(obra(), [null, {}, { created_at: "" }])).toEqual(esperado);
  });
});

// ---------- o teto: o total é o fim da linha ----------
// "Tem como subir o número do episódio e cap infinitamente" — e tinha:
// `chegouAoFim` cobre a travessia, e quem já estava ACIMA do total (ou
// desfez o "🏁 Chegou ao fim") nunca a atravessa de novo.
describe("o capítulo não passa do total", () => {
  it("corta o pedido no último capítulo cadastrado", () => {
    const o = obra({ chapter: 205, last_chapter: 206 });
    expect(limitarAoTotal(o, 206)).toBe(206);
    expect(limitarAoTotal(o, 207)).toBe(206);
    expect(limitarAoTotal(o, 900)).toBe(206);
  });

  it("abaixo do total nada muda", () => {
    expect(limitarAoTotal(obra({ chapter: 10, last_chapter: 206 }), 11)).toBe(11);
    expect(limitarAoTotal(obra({ chapter: 10, last_chapter: 206 }), 0)).toBe(0);
  });

  // O caso que o `Math.min` puro estragaria: a obra já está em 210 de
  // 206 (dado antigo, de quando não havia teto). Um teto que rebaixa
  // apagaria quatro capítulos no primeiro toque no +.
  it("não REBAIXA quem já está acima do total", () => {
    const o = obra({ chapter: 210, last_chapter: 206 });
    expect(limitarAoTotal(o, 211)).toBe(210);
    expect(limitarAoTotal(o, 210)).toBe(210);
    // e continua dando para VOLTAR: o teto é só teto
    expect(limitarAoTotal(o, 209)).toBe(209);
  });

  // A maioria dos manhwas em lançamento não tem total. Lá o número sobe
  // para sempre, e isso não é defeito — é o que "em lançamento" quer
  // dizer.
  it("sem total conhecido não há teto", () => {
    expect(limitarAoTotal(obra({ chapter: 400, last_chapter: null }), 401)).toBe(401);
    expect(limitarAoTotal(obra({ chapter: 400, last_chapter: 0 }), 5000)).toBe(5000);
    expect(limitarAoTotal(obra({ chapter: 1 }), 99)).toBe(99);
  });

  // O que não dá para comparar volta como veio, em vez de virar NaN e
  // apagar o capítulo de alguém. Texto vazio NÃO entra aqui: `Number("")`
  // é 0, e zero é um capítulo legítimo — quem apaga o campo e sai está
  // dizendo "não li nada".
  it("valor sem número volta como veio, sem virar NaN", () => {
    const o = obra({ chapter: 5, last_chapter: 10 });
    expect(limitarAoTotal(o, undefined)).toBe(undefined);
    expect(limitarAoTotal(o, "abc")).toBe("abc");
    expect(limitarAoTotal(o, "")).toBe(0);
  });

  // Um aviso que só proíbe manda a pessoa procurar sozinha: este diz o
  // número e diz a saída, na unidade do tipo.
  it("o aviso diz o total e a saída, na unidade certa", () => {
    expect(avisoDeTeto(obra({ last_chapter: 206, tipo: "manga" }))).toMatch(/206 capítulos/);
    expect(avisoDeTeto(obra({ last_chapter: 12, tipo: "anime" }))).toMatch(/12 episódios/);
    expect(avisoDeTeto(obra({ last_chapter: 660, tipo: "livro" }))).toMatch(/660 páginas/);
    expect(avisoDeTeto(obra({ last_chapter: 12 }))).toMatch(/aumente o total/i);
  });
});

// ---------- marcar "Finalizado" leva o progresso até o fim ----------
// Relato do dono: quem marcava a obra como finalizada ficava "no capítulo
// 1 ou minuto 1". O `mudarStatus` gravava só `{ status }`, então a obra
// ia para Finalizados com o número onde a pessoa parou de clicar no `+`.
//
// Não é só feio, é dado incoerente — e várias telas leem o NÚMERO e não
// o status: a soma da estante, o quadro "Lidos", o ranking, a prévia do
// link. Uma obra terminada valendo 1 capítulo puxava todas para baixo.
describe("completarProgresso", () => {
  const obra = (p = {}) => ({ id: "o", status: "lendo", chapter: 1, last_chapter: 357, ...p });

  it("leva o capítulo até o total", () => {
    expect(completarProgresso(obra(), { status: "finalizado" })).toEqual({
      status: "finalizado",
      chapter: 357,
    });
  });

  // O mesmo campo serve para as seis unidades: `last_chapter` é o total,
  // e em filme ele é a DURAÇÃO. Era o "minuto 1" do relato.
  it("vale para minuto de filme igual vale para capítulo", () => {
    const filme = obra({ tipo: "filme", chapter: 1, last_chapter: 128 });
    expect(completarProgresso(filme, { status: "finalizado" }).chapter).toBe(128);
  });

  // ---------- as quatro guardas ----------

  it("não mexe em quem já estava finalizado", () => {
    const campos = { status: "finalizado" };
    expect(completarProgresso(obra({ status: "finalizado" }), campos)).toBe(campos);
  });

  it("não mexe em mudança para outro status", () => {
    const campos = { status: "em_pausa" };
    expect(completarProgresso(obra(), campos)).toBe(campos);
  });

  // O formulário grava `chapter` e `status` juntos, com os dois valores
  // que a pessoa acabou de digitar. Completar por cima apagaria o que
  // ela escreveu na linha de cima.
  it("não passa por cima de quem mandou capítulo junto", () => {
    const campos = { status: "finalizado", chapter: 12 };
    expect(completarProgresso(obra(), campos)).toBe(campos);
  });

  // Sem `last_chapter` não existe "o fim" — a maioria dos manhwas em
  // lançamento. Inventar um número seria pior que não fazer nada.
  it("sem total conhecido, não inventa número", () => {
    const campos = { status: "finalizado" };
    expect(completarProgresso(obra({ last_chapter: null }), campos)).toBe(campos);
    expect(completarProgresso(obra({ last_chapter: 0 }), campos)).toBe(campos);
  });

  // Acontece: o total vem de uma API que atrasa. Puxar para baixo
  // apagaria leitura de verdade — mesma regra do `limitarAoTotal`.
  it("nunca rebaixa quem está acima do total", () => {
    const campos = { status: "finalizado" };
    expect(completarProgresso(obra({ chapter: 210, last_chapter: 206 }), campos)).toBe(campos);
  });

  it("nem quem já está exatamente no total", () => {
    const campos = { status: "finalizado" };
    expect(completarProgresso(obra({ chapter: 357 }), campos)).toBe(campos);
  });

  // Ele COMPÕE com o carimbo, e não substitui: os dois entram na mesma
  // gravação, e perder um deles é perder a data de fim ou o número.
  it("convive com o carimbo de fim", () => {
    const feito = completarProgresso(obra(), carimbarFim(obra(), { status: "finalizado" }));
    expect(feito.chapter).toBe(357);
    expect(feito.finalizacoes).toHaveLength(1);
  });
});
