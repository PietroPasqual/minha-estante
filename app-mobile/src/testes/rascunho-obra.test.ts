import {
  RASCUNHO_VAZIO,
  VALIDADE_DO_RASCUNHO,
  chaveDoRascunho,
  lerRascunho,
  paraGuardar,
  rascunhoMudou,
  type DadosDoRascunho,
} from "@/nucleo/rascunhoObra";

const DIGITADO: DadosDoRascunho = {
  ...RASCUNHO_VAZIO,
  tipo: "anime",
  nome: "Frieren",
  total: "28",
  tags: "fantasia, drama",
  detalhes: { ...RASCUNHO_VAZIO.detalhes, favorito: true, nota: 9, pasta: "Fantasia" },
  anotacao: "ver depois",
  anotacaoPublica: true,
};

describe("rascunho da obra nova", () => {
  it("ida e volta, por conta", () => {
    expect(lerRascunho(paraGuardar(DIGITADO, 1000), 2000)).toEqual(DIGITADO);
    expect(chaveDoRascunho("ana")).not.toBe(chaveDoRascunho("bia"));
  });

  it("formulário como abriu não é rascunho", () => {
    expect(rascunhoMudou(RASCUNHO_VAZIO)).toBe(false);
    expect(lerRascunho(paraGuardar(RASCUNHO_VAZIO, 1000), 2000)).toBeNull();
    expect(rascunhoMudou(DIGITADO)).toBe(true);
  });

  it("vale 7 dias", () => {
    const g = paraGuardar(DIGITADO, 0);
    expect(lerRascunho(g, VALIDADE_DO_RASCUNHO)).toEqual(DIGITADO);
    expect(lerRascunho(g, VALIDADE_DO_RASCUNHO + 1)).toBeNull();
  });

  it("lixo vira 'sem rascunho', e campo estranho cai no padrão", () => {
    expect(lerRascunho(null)).toBeNull();
    expect(lerRascunho("{não é json")).toBeNull();
    expect(lerRascunho(JSON.stringify({ atualizadoEm: "ontem", dados: {} }))).toBeNull();
    expect(lerRascunho(JSON.stringify({ atualizadoEm: 1, dados: null }), 2)).toBeNull();
    const estranho = JSON.stringify({
      atualizadoEm: 1,
      dados: { tipo: "livro-de-areia", nome: "Algo", status: 7, detalhes: { nota: 99 } },
    });
    expect(lerRascunho(estranho, 2)).toEqual({ ...RASCUNHO_VAZIO, nome: "Algo" });
  });
});
