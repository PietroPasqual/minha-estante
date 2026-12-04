import { describe, it, expect } from "vitest";
import { paraRetomar } from "./retomar";
import { TAG_ARQUIVO } from "./arquivo";

const dia = (n) => new Date(Date.UTC(2026, 11, n)).toISOString();
const obra = (id, extra = {}) => ({
  id,
  name: "Obra " + id,
  status: "lendo",
  tags: [],
  updated_at: dia(1),
  ...extra,
});

describe("para retomar", () => {
  it("com poucas obras em andamento e nada novo, não aparece", () => {
    const obras = [obra("a"), obra("b"), obra("c")];
    expect(paraRetomar(obras, {})).toEqual([]);
  });

  it("uma obra com capítulo novo basta para aparecer, mesmo com poucas", () => {
    const obras = [obra("a"), obra("b", { updated_at: dia(5) })];
    const r = paraRetomar(obras, { a: 2 });
    expect(r.map((x) => x.obra.id)).toEqual(["a", "b"]);
    expect(r[0].novos).toBe(2);
    expect(r[1].novos).toBe(0);
  });

  it("novidade vem antes da data, e mais capítulos antes de menos", () => {
    const obras = [
      obra("recente", { updated_at: dia(20) }),
      obra("um", { updated_at: dia(2) }),
      obra("tres", { updated_at: dia(1) }),
    ];
    const r = paraRetomar(obras, { um: 1, tres: 3 });
    expect(r.map((x) => x.obra.id)).toEqual(["tres", "um", "recente"]);
  });

  it("sem novidade, com muitas em andamento, ordena pela última mexida e corta em quatro", () => {
    const obras = [1, 2, 3, 4, 5, 6].map((n) => obra("o" + n, { updated_at: dia(n) }));
    const r = paraRetomar(obras, {});
    expect(r.map((x) => x.obra.id)).toEqual(["o6", "o5", "o4", "o3"]);
  });

  it("só entra o que está Lendo e fora do arquivo", () => {
    const obras = [
      obra("lendo"),
      obra("fim", { status: "finalizado" }),
      obra("fila", { status: "comecar" }),
      obra("pausa", { status: "em_pausa" }),
      obra("guardada", { tags: [TAG_ARQUIVO] }),
    ];
    const r = paraRetomar(obras, { lendo: 1, fim: 9, fila: 9, pausa: 9, guardada: 9 });
    expect(r.map((x) => x.obra.id)).toEqual(["lendo"]);
  });

  it("aguenta entrada ruim", () => {
    expect(paraRetomar(null)).toEqual([]);
    expect(paraRetomar([null, obra("a", { updated_at: "lixo" })], { a: 1 })).toHaveLength(1);
  });
});
