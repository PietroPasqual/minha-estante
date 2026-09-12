import { lerBuscaOpenLibrary } from "@/nucleo/catalogo/openlibrary";
import { lerLista } from "@/nucleo/catalogo/tmdb";
import type { Sugestao } from "@/nucleo/catalogo/tipos";
import { criarPorteiro } from "@/nucleo/limite";
import type { NomeDeTipo } from "@/nucleo/tipos";

export const TEMPO_LIMITE_MS = 8_000;
export const QUANTAS_SUGESTOES = 5;

// ---------- de onde vem cada tipo ----------
// O TMDB passa pela Edge Function porque a chave dele não pode aparecer no
// app (regra 1). A Open Library vai direto: API aberta, sem chave. Mangá e
// anime ficam para o passo do AniList e do MangaDex — hoje eles caem na
// lista vazia, que é o mesmo que a fonte não existir.
export type Fonte = "tmdb" | "openlibrary" | "nenhuma";

export const fonteDe = (tipo: NomeDeTipo): Fonte => {
  if (tipo === "serie" || tipo === "dorama" || tipo === "filme") return "tmdb";
  if (tipo === "livro") return "openlibrary";
  return "nenhuma";
};

// Uma requisição sem prazo fica pendurada para sempre numa conexão ruim, e
// a tela nunca sai de "buscando…". O `AbortController` é o que existe nos
// dois sistemas.
export async function buscarComPrazo(
  url: string,
  ms = TEMPO_LIMITE_MS,
  opcoes: RequestInit = {},
  buscar: typeof fetch = fetch
): Promise<Response> {
  const controle = new AbortController();
  const corta = setTimeout(() => controle.abort(), ms);
  try {
    return await buscar(url, { ...opcoes, signal: controle.signal });
  } finally {
    clearTimeout(corta);
  }
}

export const porteiroOpenLibrary = criarPorteiro({ padrao: 60, teto: 300 });

export type Invocador = (
  nome: string,
  corpo: Record<string, unknown>
) => Promise<{ data: unknown; error: unknown }>;

export type Ambiente = {
  invocar: Invocador;
  buscar?: typeof fetch;
  agora?: () => number;
};

// ---------- a resposta da função diz mais do que "deu" ou "não deu" ----------
// `semChave` é fonte não configurada, `limite` é cota estourada, `vazio` é
// busca sem resultado. Nenhum dos três é erro: os três viram lista vazia e
// a tela segue. Tratar "sem chave" como falha faria a pessoa tentar de novo
// contra uma configuração que nunca vai mudar sozinha.
async function viaTmdb(termo: string, tipo: NomeDeTipo, ambiente: Ambiente): Promise<Sugestao[]> {
  try {
    const { data, error } = await ambiente.invocar("buscar-tmdb", { nome: termo, tipo });
    if (error || !data || typeof data !== "object") return [];
    const corpo = data as Record<string, unknown>;
    if (corpo.erro || corpo.vazio || corpo.semChave || corpo.limite) return [];
    return lerLista(corpo, tipo);
  } catch {
    // função ausente ou fora do ar: a tela continua aceitando o nome digitado
    return [];
  }
}

const CAMPOS_OL = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject";

// `fields` explícito porque a resposta padrão traz dezenas de campos por
// resultado e o app usa sete. Pedir só o que se usa é a diferença entre uma
// resposta de KB e uma de centenas deles no celular.
async function viaOpenLibrary(termo: string, ambiente: Ambiente): Promise<Sugestao[]> {
  const agora = ambiente.agora ?? Date.now;
  if (porteiroOpenLibrary.barrado(agora())) return [];

  try {
    const url =
      "https://openlibrary.org/search.json" +
      `?q=${encodeURIComponent(termo)}&limit=${QUANTAS_SUGESTOES}&fields=${CAMPOS_OL}`;
    const r = await buscarComPrazo(url, TEMPO_LIMITE_MS, {}, ambiente.buscar ?? fetch);

    // Um 429 virando lista vazia é indistinguível de "não achei nada": a
    // pessoa apaga uma letra, digita de novo, e cada tentativa empurra o
    // limite para a frente.
    if (r.status === 429) {
      porteiroOpenLibrary.barrar(r.headers?.get?.("Retry-After") ?? null, agora());
      return [];
    }
    if (!r.ok) return [];
    return lerBuscaOpenLibrary(await r.json(), QUANTAS_SUGESTOES);
  } catch {
    return [];
  }
}

export async function buscarSugestoes(
  termo: string,
  tipo: NomeDeTipo,
  ambiente: Ambiente
): Promise<Sugestao[]> {
  const limpo = termo.trim();
  if (limpo.length < 2) return [];

  const fonte = fonteDe(tipo);
  if (fonte === "tmdb") return viaTmdb(limpo, tipo, ambiente);
  if (fonte === "openlibrary") return viaOpenLibrary(limpo, ambiente);
  return [];
}
