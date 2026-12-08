import { chaveDeGenero } from "@/nucleo/generos";
import {
  conferirCapa,
  conferirCapitulo,
  conferirLink,
  conferirNota,
  conferirPasta,
  conferirTemporada,
  type Recusa,
} from "@/nucleo/limites";
import { TIPOS, type NomeDeTipo } from "@/nucleo/tipos";

// ---------- "não achei" e "não respondeu" são frases diferentes ----------
// Antes as duas eram uma só, e o site já separava: dizer "não achei" com o
// catálogo fora do ar manda a pessoa desistir da capa sem motivo, e dizer
// "erro" quando a obra só não existe lá convida a tentar à toa. As duas
// terminam no mesmo lugar: preencher à mão funciona igual.
//
// E cada uma muda entre o que se LÊ (mangá, livro) e o que se VÊ (série,
// dorama, anime, filme), porque o catálogo e a saída são outros: série e
// filme vêm do TMDB e anime do AniList, que acham melhor pelo título
// original — a dica que o botão de busca do site já dá.
export function fraseDaBusca(tipo: NomeDeTipo, nome: string, falhou: boolean): string {
  const ver = TIPOS[tipo].infinitivo === "ver";
  if (falhou) {
    return ver
      ? "O catálogo de séries, filmes e animes não respondeu agora. Tente de novo em instantes — ou preencha à mão, que funciona igual."
      : "O catálogo de mangás e livros não respondeu agora. Tente de novo em instantes — ou preencha à mão, que funciona igual.";
  }
  return ver
    ? `Não achei "${nome}" entre séries, filmes e animes. Eles aparecem melhor pelo título original — tente assim, ou preencha à mão (só não vem a capa nem a contagem).`
    : `Não achei "${nome}" entre mangás e livros. Dá para preencher à mão — funciona igual, só não vem a capa nem a contagem.`;
}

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

// ---------- as tags que a pessoa já usa (Passo 16r) ----------
// Digitar "acao" numa obra e "ação" na outra parte a estante em duas. A
// Nova obra oferece as tags que já existem nas outras obras, das mais
// usadas para as menos, e filtra pelo pedaço que está sendo digitado
// (o que vem depois da última vírgula). As de sistema ("_arquivada") e
// as que já estão no campo ficam de fora.
const pedacos = (texto: string) => texto.split(",").map((t) => t.trim());

export function tagsDaEstante(
  obras: readonly { tags: readonly string[] }[],
  digitado: string,
  limite = 12
): string[] {
  const contagem = new Map<string, { nome: string; vezes: number }>();
  for (const obra of obras) {
    for (const bruta of obra.tags) {
      const nome = bruta.trim();
      if (!nome || nome.startsWith("_")) continue;
      const chave = chaveDeGenero(nome);
      const atual = contagem.get(chave);
      if (atual) atual.vezes += 1;
      else contagem.set(chave, { nome, vezes: 1 });
    }
  }
  const partes = pedacos(digitado);
  const fragmento = chaveDeGenero(partes[partes.length - 1]);
  const jaTem = new Set(partes.slice(0, -1).map(chaveDeGenero));
  return [...contagem.entries()]
    .filter(([chave]) => !jaTem.has(chave) && chave !== fragmento)
    .filter(([chave]) => !fragmento || chave.includes(fragmento))
    .sort(([, a], [, b]) => b.vezes - a.vezes || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, limite)
    .map(([, v]) => v.nome);
}

// Tocar numa tag oferecida completa o pedaço que está sendo digitado, ou
// acrescenta no fim, e deixa a vírgula pronta para a próxima.
export function acrescentarTag(digitado: string, tag: string): string {
  const prontas = pedacos(digitado).slice(0, -1).filter(Boolean);
  return [...prontas, tag].join(", ") + ", ";
}

// Pastas já usadas nas outras obras da estante, das mais usadas para as menos,
// filtradas pelo texto digitado no campo Pasta.
export function pastasDaEstante(
  obras: readonly { serie?: string | null }[],
  digitado: string,
  limite = 8
): string[] {
  const contagem = new Map<string, { nome: string; vezes: number }>();
  for (const obra of obras) {
    const nome = obra.serie?.trim() ?? "";
    if (!nome) continue;
    const chave = chaveDeGenero(nome);
    const atual = contagem.get(chave);
    if (atual) atual.vezes += 1;
    else contagem.set(chave, { nome, vezes: 1 });
  }
  const alvo = chaveDeGenero(digitado.trim());
  return [...contagem.entries()]
    .filter(([chave]) => chave !== alvo && (!alvo || chave.includes(alvo)))
    .sort(([, a], [, b]) => b.vezes - a.vezes || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, limite)
    .map(([, v]) => v.nome);
}
