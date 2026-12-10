import { contarFiltros, type Criterios } from "@/nucleo/filtros";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o que a Estante diz quando não há nada a mostrar ----------
// A ordem importa: estante vazia de verdade ensina a adicionar; filtro
// que não acha nada diz que é o filtro; e a aba Favoritos ensina a marcar,
// porque até o Passo 9a não havia como (ADR 0027).
//
// Cada caso tem o título e a frase do `.empty` do site (Passo 16y, ADR
// 0074): o título diz o que está vazio, e a frase, o que fazer.
export type AcaoDoVazio = {
  tipo: "adicionar" | "descobrir" | "limpar" | "todas" | "sairDoArquivo" | "sairDaPasta";
  rotulo: string;
};
export type Vazio = {
  titulo: string;
  texto: string;
  rosto?: string;
  acao?: AcaoDoVazio;
  outraAcao?: AcaoDoVazio;
};

const VER_TODAS: AcaoDoVazio = { tipo: "todas", rotulo: "Ver todas" };

// O "+" saiu do canto da lista e foi para o meio da barra de abas (ADR
// 0062); a frase dizia "no canto" desde então.
//
// Dois caminhos: digitar a obra, ou escolher entre as populares da
// Descobrir sem abrir o teclado — o mesmo "comece sem digitar" da Home.
export const ESTANTE_VAZIA: Vazio = {
  titulo: "Estante vazia",
  texto: "Adicione a primeira obra ou escolha entre as mais populares.",
  acao: { tipo: "adicionar", rotulo: "Adicionar obra" },
  outraAcao: { tipo: "descobrir", rotulo: "Explorar populares" },
};

export function mensagemDeVazio({
  carregando,
  visiveis,
  todas,
  criterios,
}: {
  carregando: boolean;
  visiveis: readonly Obra[];
  todas: readonly Obra[];
  criterios: Criterios;
}): Vazio | null {
  if (carregando || visiveis.length > 0) return null;
  if (todas.length === 0) return ESTANTE_VAZIA;
  if (criterios.mostrarArquivadas)
    return {
      titulo: "Arquivo vazio",
      texto: "Nenhuma obra arquivada com esses filtros.",
      acao: { tipo: "sairDoArquivo", rotulo: "Sair do arquivo" },
    };
  if (contarFiltros(criterios) > 0)
    return {
      titulo: "Nada encontrado",
      texto: "Nenhuma obra com essa busca ou esses filtros.",
      rosto: "(・_・?)",
      acao: { tipo: "limpar", rotulo: "Limpar busca e filtros" },
    };
  if (criterios.aba === "favoritos")
    return {
      titulo: "Nenhum favorito",
      texto: "Toque na estrela de uma obra para marcá-la.",
      acao: VER_TODAS,
    };
  return { titulo: "Nada por aqui", texto: "Nenhuma obra nesta aba.", acao: VER_TODAS };
}

export const PASTA_VAZIA: Vazio = {
  titulo: "Pasta vazia",
  texto: "Nenhuma obra nesta pasta.",
  acao: { tipo: "sairDaPasta", rotulo: "Sair da pasta" },
};
