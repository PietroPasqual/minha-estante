import { describe, it, expect, beforeEach } from "vitest";
import { _reiniciar } from "./armazenamento";
import {
  guardarObrasDaDemonstracao,
  obrasDaDemonstracao,
  entradaDaDemonstracao,
} from "./demonstracaoGuardada";
import { obraDeEntrada } from "./importar";

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
});

describe("o que a pessoa montou na demonstração", () => {
  it("guarda só as obras que ela criou, não os exemplos do app", () => {
    guardarObrasDaDemonstracao([
      { id: "exemplo-1", name: "Berserk" },
      {
        id: "demo-nova-1",
        name: "Frieren",
        tipo: "anime",
        chapter: 8,
        last_chapter: 28,
        status: "lendo",
      },
    ]);
    expect(obrasDaDemonstracao().map((o) => o.name)).toEqual(["Frieren"]);
  });

  it("sem obra criada, não guarda nada (e apaga o que havia)", () => {
    guardarObrasDaDemonstracao([{ id: "demo-nova-1", name: "X" }]);
    guardarObrasDaDemonstracao([{ id: "exemplo-1", name: "Berserk" }]);
    expect(obrasDaDemonstracao()).toEqual([]);
  });

  it("depois de uma semana, a demonstração esquecida não volta", () => {
    guardarObrasDaDemonstracao([{ id: "demo-nova-1", name: "X" }], 0);
    expect(obrasDaDemonstracao(8 * 24 * 3600 * 1000)).toEqual([]);
  });

  it("vira obra pelo mesmo caminho de uma importação, com status e progresso", () => {
    const obra = obraDeEntrada(
      entradaDaDemonstracao({
        name: "Frieren",
        tipo: "anime",
        chapter: 8,
        last_chapter: 28,
        status: "lendo",
      })
    );
    expect(obra).toMatchObject({
      name: "Frieren",
      tipo: "anime",
      chapter: 8,
      last_chapter: 28,
      status: "lendo",
    });
  });
});
