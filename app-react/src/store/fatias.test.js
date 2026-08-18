import { describe, it, expect } from "vitest";
import { criarAuthSlice } from "./authSlice";
import { criarColecoesSlice } from "./colecoesSlice";
import { criarEstanteSlice } from "./estanteSlice";
import { criarPastasSlice } from "./pastasSlice";
import { criarSessaoLeituraSlice } from "./sessaoLeituraSlice";
import { criarSocialSlice } from "./socialSlice";
import { criarSyncSlice } from "./syncSlice";
import { criarUiSlice } from "./uiSlice";
import { useStore } from "./useStore";

// As fatias são espalhadas num objeto só. Se duas definirem a mesma
// chave, a última vence — EM SILÊNCIO. Nada avisa: sem erro, sem aviso
// no console, e o teste que cobre a ação perdida continua passando,
// porque a versão que sobrou provavelmente faz quase a mesma coisa.
//
// É o único risco que o fatiamento introduziu, e é este teste que o
// segura.
const fabricas = {
  authSlice: criarAuthSlice,
  colecoesSlice: criarColecoesSlice,
  estanteSlice: criarEstanteSlice,
  pastasSlice: criarPastasSlice,
  sessaoLeituraSlice: criarSessaoLeituraSlice,
  socialSlice: criarSocialSlice,
  syncSlice: criarSyncSlice,
  uiSlice: criarUiSlice,
};

// `set` e `get` de mentira: as fábricas só montam o objeto, nenhuma
// delas chama isto na hora de criar.
const chavesDe = (fabrica) =>
  Object.keys(
    fabrica(
      () => {},
      () => ({})
    )
  );

describe("as fatias não brigam por chave", () => {
  it("nenhuma chave é definida em duas fatias", () => {
    const dono = {};
    const brigas = [];
    for (const [nome, fabrica] of Object.entries(fabricas)) {
      for (const chave of chavesDe(fabrica)) {
        if (dono[chave]) brigas.push(`${chave}: ${dono[chave]} e ${nome}`);
        else dono[chave] = nome;
      }
    }
    expect(brigas).toEqual([]);
  });

  // Se a soma não bater, alguma chave está sendo engolida na composição.
  it("o store tem exatamente a soma das fatias", () => {
    const soma = Object.values(fabricas).reduce((n, f) => n + chavesDe(f).length, 0);
    expect(Object.keys(useStore.getState())).toHaveLength(soma);
  });

  // O fatiamento foi feito com um script que corta o arquivo por chave.
  // Um erro dele poderia deixar uma fatia vazia sem nada quebrar — o app
  // seguiria funcionando com uma funcionalidade inteira ausente.
  it("nenhuma fatia ficou vazia", () => {
    for (const [nome, fabrica] of Object.entries(fabricas)) {
      expect(chavesDe(fabrica).length, nome).toBeGreaterThan(0);
    }
  });
});

// A condição que permitiu fatiar sem tocar em nenhum dos cinco testes do
// contrato de performance: a API pública não mudou. Estas ações são as
// que aqueles testes chamam por `getState()`.
describe("a API pública que os testes do contrato usam continua de pé", () => {
  it("as ações que mexem em obras existem e são funções", () => {
    const s = useStore.getState();
    for (const nome of [
      "mudarCap",
      "definirCap",
      "toggleFavorito",
      "mudarStatus",
      "reler",
      "definirObras",
      "salvarCampos",
      "reverterObra",
      "salvarObra",
      "aplicarEmLote",
      "arquivarSelecionadas",
      "alternarArquivo",
      "pedirExclusao",
    ]) {
      expect(typeof s[nome], nome).toBe("function");
    }
  });

  it("as travessias entre fatias existem", () => {
    const s = useStore.getState();
    // authSlice chama sincronizar (syncSlice)
    expect(typeof s.sincronizar).toBe("function");
    // estanteSlice e syncSlice chamam mostrarToast (uiSlice)
    expect(typeof s.mostrarToast).toBe("function");
    // syncSlice e socialSlice chamam definirObras (estanteSlice)
    expect(typeof s.definirObras).toBe("function");
    // uiSlice lê amizades (socialSlice) em `recomendar`
    expect(Array.isArray(s.amizades)).toBe(true);
  });
});
