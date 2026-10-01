import { conciliar, type ObraDoServidor, type Pendencia } from "@/nucleo/conciliar";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

const A = uuidDeTeste(1);
const B = uuidDeTeste(2);
const C = uuidDeTeste(3);

const obra = (id: string, nome = id): ObraDoServidor => ({
  id,
  name: nome,
  chapter: 0,
  lastChapter: null,
  status: "lendo",
  tipo: "manga",
  coverUrl: null,
  favorite: false,
  rating: null,
  tags: [],
  serie: null,
  primeiroCapitulo: null,
  releituras: [],
  finalizacoes: [],
  criadaEm: null,
  resenha: null,
  resenhaSpoiler: false,
  nota: null,
  notaPublica: false,
  volumes: [],
  temporada: null,
  midiaId: null,
  pubStatus: null,
  link: null,
  atualizadaEm: 1,
});

const pendente = (p: Partial<Pendencia> & Pick<Pendencia, "tipo">): Pendencia => ({
  id: null,
  tmp: null,
  obraId: null,
  quarentena: false,
  ...p,
});

const ids = (lista: readonly { id: string }[]) => lista.map((o) => o.id).sort();

describe("a descida sem nada pendente: o servidor é a verdade", () => {
  it("estante vazia no aparelho recebe tudo — o caso de quem vem da web", () => {
    const plano = conciliar([obra(A), obra(B)], [], []);
    expect(ids(plano.gravar)).toEqual([A, B]);
    expect(plano.apagar).toEqual([]);
  });

  it("obra que existe dos dois lados é atualizada com a versão do servidor", () => {
    const plano = conciliar([obra(A, "nome novo")], [A], []);
    expect(plano.gravar.map((o) => o.name)).toEqual(["nome novo"]);
  });

  it("obra que sumiu do servidor foi apagada em outro aparelho, e sai daqui", () => {
    expect(conciliar([obra(A)], [A, B], []).apagar).toEqual([B]);
  });

  it("servidor vazio e aparelho com obras reais: todas saem", () => {
    expect(conciliar([], [A, B], []).apagar.sort()).toEqual([A, B]);
  });
});

describe("o que ainda não subiu não é pisado", () => {
  it("obra com alteração na fila fica como está no aparelho", () => {
    const plano = conciliar([obra(A, "velho")], [A], [pendente({ tipo: "update", id: A })]);
    expect(plano.gravar).toEqual([]);
    expect(plano.protegidas).toBe(1);
  });

  it("e não é apagada, mesmo se o servidor não a tiver", () => {
    expect(conciliar([], [A], [pendente({ tipo: "update", id: A })]).apagar).toEqual([]);
  });

  it("a leitura pendente protege a obra dela", () => {
    const plano = conciliar([obra(A)], [A], [pendente({ tipo: "leitura", id: A })]);
    expect(plano.gravar).toEqual([]);
  });

  it("a atividade protege pela obra_id", () => {
    const plano = conciliar([obra(A)], [A], [pendente({ tipo: "atividade", obraId: A })]);
    expect(plano.gravar).toEqual([]);
  });

  it("obra tmp_ que o servidor não tem ainda não subiu, e fica", () => {
    const tmp = `tmp_${C}`;
    const plano = conciliar([], [tmp], [pendente({ tipo: "insert", tmp })]);
    expect(plano.apagar).toEqual([]);
    expect(plano.remapear).toEqual([]);
  });

  it("e fica mesmo sem operação na fila — a pessoa cadastrou, não se apaga", () => {
    expect(conciliar([], [`tmp_${C}`], []).apagar).toEqual([]);
  });

  it("obra apagada aqui, com o delete na fila, não volta", () => {
    const plano = conciliar([obra(A)], [], [pendente({ tipo: "delete", id: A })]);
    expect(plano.gravar).toEqual([]);
  });
});

describe("a quarentena não protege — o servidor já recusou", () => {
  it("update recusado: vale a versão do servidor", () => {
    const plano = conciliar(
      [obra(A, "do servidor")],
      [A],
      [pendente({ tipo: "update", id: A, quarentena: true })]
    );
    expect(plano.gravar.map((o) => o.name)).toEqual(["do servidor"]);
  });

  it("delete recusado: a obra volta, porque no servidor ela continua lá", () => {
    const plano = conciliar([obra(A)], [], [pendente({ tipo: "delete", id: A, quarentena: true })]);
    expect(ids(plano.gravar)).toEqual([A]);
  });

  it("update recusado de obra que sumiu do servidor: sai", () => {
    const plano = conciliar([], [A], [pendente({ tipo: "update", id: A, quarentena: true })]);
    expect(plano.apagar).toEqual([A]);
  });

  it("mas o tmp_ com insert recusado fica: não há versão do servidor para mostrar", () => {
    const tmp = `tmp_${C}`;
    expect(
      conciliar([], [tmp], [pendente({ tipo: "insert", tmp, quarentena: true })]).apagar
    ).toEqual([]);
  });
});

// ---------- a cura do remapeamento perdido ----------
// O insert passou, o app foi fechado antes da troca de id, e a obra ficou
// `tmp_` no aparelho. Sem a cura, a próxima descida traria a mesma obra com
// o id real e a estante mostraria duas.
describe("o tmp_ cujo id real o servidor já tem", () => {
  it("é remapeado, e a obra entra uma vez só", () => {
    const tmp = `tmp_${C}`;
    const plano = conciliar([obra(C)], [tmp], []);
    expect(plano.remapear).toEqual([{ de: tmp, para: C }]);
    expect(ids(plano.gravar)).toEqual([C]);
    expect(plano.apagar).toEqual([]);
  });

  it("com o insert ainda na fila: remapeia, mas não sobrescreve", () => {
    const tmp = `tmp_${C}`;
    const plano = conciliar([obra(C)], [tmp], [pendente({ tipo: "insert", tmp })]);
    expect(plano.remapear).toEqual([{ de: tmp, para: C }]);
    expect(plano.gravar).toEqual([]);
    expect(plano.protegidas).toBe(1);
  });

  it("uma alteração enfileirada com o id temporário protege a forma real", () => {
    const plano = conciliar([obra(C)], [C], [pendente({ tipo: "update", id: `tmp_${C}` })]);
    expect(plano.gravar).toEqual([]);
  });

  it("tmp_ sem UUID (de antes dos ids UUID) não tem id real para deduzir, e fica", () => {
    const plano = conciliar([obra(C)], ["tmp_k2j3h4"], []);
    expect(plano.remapear).toEqual([]);
    expect(plano.apagar).toEqual([]);
  });

  it("se o id real JÁ está no aparelho, não remapeia por cima", () => {
    const tmp = `tmp_${C}`;
    expect(conciliar([obra(C)], [tmp, C], []).remapear).toEqual([]);
  });
});

describe("o que vem do servidor", () => {
  it("a mesma obra duas vezes (página repetida) entra uma vez, a última", () => {
    const plano = conciliar([obra(A, "primeira"), obra(A, "segunda")], [], []);
    expect(plano.gravar.map((o) => o.name)).toEqual(["segunda"]);
  });

  it("o plano não inventa obra: tudo o que grava veio do servidor", () => {
    const servidor = [obra(A), obra(B)];
    const plano = conciliar(servidor, [C, `tmp_${uuidDeTeste(9)}`], []);
    for (const o of plano.gravar) expect(servidor).toContain(o);
  });
});
