import {
  conferirCapa,
  conferirCapitulo,
  conferirLink,
  conferirNota,
  conferirPasta,
  conferirTemporada,
  type Recusa,
} from "@/nucleo/limites";

// ---------- os detalhes de quem já sabe mais da obra (Passo 16o, ADR 0069) ----------
// O "Adicionar" da web (`ObraForm.jsx`) aceita, já na criação, o favorito,
// a nota, a pasta, o link, a capa, o capítulo inicial, a temporada e a
// anotação. No app, isso ficava para depois, no detalhe e no Editar.
//
// Tudo é conferido ANTES de a obra entrar: uma recusa depois do
// `adicionar` deixaria a obra pela metade (entrou, mas sem a pasta que a
// pessoa digitou). Vazio é "não disse", e não vira campo.
export type DetalhesDaNovaObra = {
  favorito: boolean;
  nota: number | null;
  pasta: string;
  link: string;
  capa: string;
  capituloInicial: string;
  temporada: string;
};

export const DETALHES_VAZIOS: DetalhesDaNovaObra = {
  favorito: false,
  nota: null,
  pasta: "",
  link: "",
  capa: "",
  capituloInicial: "",
  temporada: "",
};

export type CamposDosDetalhes = {
  favorite?: true;
  rating?: number;
  serie?: string;
  link?: string;
  primeiroCapitulo?: number;
  temporada?: number;
};

const numero = (texto: string) => Number(texto.trim().replace(",", "."));

// `capa` volta à parte: ela entra no próprio `adicionar` (a sugestão do
// catálogo também a preenche), e não num segundo passo.
export function lerDetalhes(
  d: DetalhesDaNovaObra,
  { comTemporada }: { comTemporada: boolean }
): { campos: CamposDosDetalhes; capa: string | null; recusa: Recusa | null } {
  const campos: CamposDosDetalhes = {};
  const pasta = d.pasta.trim();
  const link = d.link.trim();
  const capa = d.capa.trim();
  const inicial = d.capituloInicial.trim();
  const temporada = comTemporada ? d.temporada.trim() : "";
  const inicialN = inicial ? numero(inicial) : null;
  const temporadaN = temporada ? numero(temporada) : null;

  const recusa =
    (d.nota === null ? null : conferirNota(d.nota)) ??
    (pasta ? conferirPasta(pasta) : null) ??
    (link ? conferirLink(link) : null) ??
    (capa ? conferirCapa(capa) : null) ??
    (inicialN === null ? null : conferirCapitulo(inicialN, "capituloInicial")) ??
    conferirTemporada(temporadaN);
  if (recusa) return { campos, capa: null, recusa };

  if (d.favorito) campos.favorite = true;
  if (d.nota !== null && d.nota > 0) campos.rating = d.nota;
  if (pasta) campos.serie = pasta;
  if (link) campos.link = link;
  if (inicialN !== null) campos.primeiroCapitulo = inicialN;
  if (temporadaN !== null) campos.temporada = temporadaN;
  return { campos, capa: capa || null, recusa: null };
}

// Quantos detalhes a pessoa já preencheu: o resumo do "Mais detalhes"
// fechado conta, para ninguém esquecer o que escreveu lá dentro.
export function quantosDetalhes(d: DetalhesDaNovaObra, anotacao: string): number {
  return [
    d.favorito,
    d.nota !== null && d.nota > 0,
    d.pasta.trim(),
    d.link.trim(),
    d.capa.trim(),
    d.capituloInicial.trim(),
    d.temporada.trim(),
    anotacao.trim(),
  ].filter(Boolean).length;
}
