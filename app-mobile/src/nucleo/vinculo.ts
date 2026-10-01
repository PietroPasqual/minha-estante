import { idExterno } from "@/nucleo/catalogo/ids";
import { TIPOS, TIPO_PADRAO, normalizar, type NomeDeTipo } from "@/nucleo/tipos";

// ---------- a mesma obra, dos dois lados da ponte (Passo 9e, ADR 0031) ----------
// Porte de `lib/vinculoCatalogo.js`, conferido por vetor. O catálogo fala de
// MÍDIA (a linha compartilhada) e a estante fala de OBRA (a sua cópia). Toda
// tela de descoberta pergunta, antes de desenhar um botão: "esta mídia já
// está na minha estante, e em qual obra?".
//
// O `midia_id` ganha quando existe. Sem ele, o NOME vale só junto do TIPO:
// o mangá e o anime de "Vinland Saga" são duas obras, com dois progressos,
// e fundi-los diria "já está na sua estante" a quem quer começar a
// adaptação. A maior parte da estante nasceu antes do catálogo (769 das
// 1.029 obras de produção não têm vínculo), e sem o nome quem já tem a
// obra à moda antiga ganharia uma cópia.
type ObraDoIndice = { name: string; tipo?: string | null; midiaId?: string | null };
export type MidiaDoIndice = {
  midia_id?: string | null;
  titulo?: string | null;
  name?: string | null;
  tipo?: string | null;
};

// Tipo ausente ou desconhecido é "manga", a régua do `tipoDe`. Exportado
// porque adicionar uma mídia precisa do NOME do tipo, e não do objeto.
export const nomeDoTipo = (v: string | null | undefined): NomeDeTipo =>
  v && (Object.keys(TIPOS) as string[]).includes(v) ? (v as NomeDeTipo) : TIPO_PADRAO;

// `null` sem nome: uma chave vazia casaria com todas as outras sem nome. O
// `:` é seguro porque o `normalizar` só deixa letras, números e espaço.
const chaveDeNome = (nome: string | null | undefined, tipo: string | null | undefined) => {
  const limpo = normalizar(nome);
  return limpo ? `${nomeDoTipo(tipo)}:${limpo}` : null;
};

// Montado uma vez por mudança na estante: a tela pergunta vinte vezes
// seguidas, e varrer centenas de obras por cartão seria vinte varreduras.
export function indiceDaEstante<T extends ObraDoIndice>(obras: readonly T[] | null | undefined) {
  const porId = new Map<string, T>();
  const porNome = new Map<string, T>();
  for (const o of obras ?? []) {
    if (!o) continue;
    // A PRIMEIRA vence, nos dois mapas: quem tem a obra repetida cai sempre
    // na mesma cópia.
    if (o.midiaId && !porId.has(o.midiaId)) porId.set(o.midiaId, o);
    const chave = chaveDeNome(o.name, o.tipo);
    if (chave && !porNome.has(chave)) porNome.set(chave, o);
  }
  return {
    obraDe(midia: MidiaDoIndice | null | undefined): T | null {
      if (!midia) return null;
      const vinculada = midia.midia_id ? porId.get(midia.midia_id) : undefined;
      if (vinculada) return vinculada;
      const chave = chaveDeNome(midia.titulo || midia.name, midia.tipo);
      return (chave && porNome.get(chave)) || null;
    },
  };
}

// A identidade de uma mídia numa chave: a trava contra o toque dobrado.
export function chaveDaMidia(midia: MidiaDoIndice | null | undefined): string | null {
  if (!midia) return null;
  return midia.midia_id || chaveDeNome(midia.titulo || midia.name, midia.tipo);
}

// ---------- o que sobe para vincular ----------
// O `p_ids` do `paraMidia` da web: os ids externos limpos (tudo vira texto,
// "0" não é id), nas seis fontes que o catálogo conhece. A Edge Function
// `catalogo-verificado` recebe só isto e o tipo — título, capa e total ela
// consulta na fonte. Sem id, ou sem título, não há o que vincular: uma
// chamada que já se sabe que vai falhar é requisição desperdiçada.
const FONTES_DO_VINCULO = ["anilist", "mangadex", "mal", "mangaupdates", "tmdb", "imdb"] as const;

export function idsParaVincular(
  sugestao: { titulo?: unknown; ids?: unknown } | null | undefined
): Record<string, string> | null {
  if (!sugestao) return null;
  const ids =
    sugestao.ids && typeof sugestao.ids === "object"
      ? (sugestao.ids as Record<string, unknown>)
      : {};
  const limpos: Record<string, string> = {};
  for (const chave of FONTES_DO_VINCULO) {
    const v = idExterno(ids[chave]);
    if (v) limpos[chave] = v;
  }
  if (!Object.keys(limpos).length) return null;
  const titulo = typeof sugestao.titulo === "string" ? sugestao.titulo.trim() : "";
  return titulo ? limpos : null;
}
