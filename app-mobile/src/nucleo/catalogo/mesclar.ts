import type { Sugestao } from "@/nucleo/catalogo/tipos";
import { normalizar } from "@/nucleo/tipos";

export type SugestaoComNota = Sugestao & { nota?: number };

// Entre duas listas de catálogos sem id em comum (Open Library e AniList),
// o título não é "o desempate possível" — é o ÚNICO parentesco que existe.
// Por isso `porTitulo` é parâmetro, e não padrão: ligá-lo para todo mundo
// mudaria a junção de mangá, onde o id existe e é confiável, em troca de
// nada.
const CHAVES = ["anilist", "mal", "mangaupdates", "mangadex"];

export function chavesDe(sug: SugestaoComNota | null | undefined, porTitulo = false): string[] {
  const ids = sug?.ids ?? {};
  const fora = CHAVES.filter((k) => ids[k]).map((k) => `${k}:${ids[k]}`);
  if (fora.length > 0) {
    if (!porTitulo) return fora;
    const t = normalizar(sug?.titulo);
    return t ? [...fora, `t:${t}`] : fora;
  }
  // Sem id externo, o título normalizado é o que sobra. `normalizar` joga
  // fora tudo que não é a-z0-9, então título só em coreano vira string
  // vazia — e chave vazia casaria TODAS as entradas assim entre si. Nesse
  // caso é melhor não ter chave: a obra fica sozinha.
  const t = normalizar(sug?.titulo);
  return t ? [`t:${t}`] : [];
}

// ---------- a capa do MangaDex não serve fora do MangaDex ----------
// O `uploads.mangadex.org` responde com um cartão escrito "You can read the
// at MANGADEX" quando a imagem é pedida de outro domínio. A requisição dá
// certo, a imagem carrega, e o que aparece na lista é um aviso no lugar de
// toda capa. Não dá para descobrir isso pelo status HTTP — só olhando o
// pixel —, então a regra é pela ORIGEM.
export const capaQueCarrega = (url: unknown): string | null =>
  typeof url === "string" && url.trim() && !/uploads\.mangadex\.org/i.test(url) ? url : null;

const vazio = (v: unknown): boolean => v === null || v === undefined || v === "";

// ---------- juntar dois registros da mesma obra ----------
// Campo a campo, e sempre do mesmo jeito: quem tem dado ganha de quem não
// tem. Onde os dois têm, vale a ordem em que as listas chegaram — por isso
// `mesclarSugestoes` recebe a preferida primeiro.
//
// `total` é a exceção: entre duas versões da mesma obra vale a MAIOR
// contagem. O MangaDex costuma trazer 0 e o AniList o número certo; quando
// os dois trazem, o maior é o que está mais atualizado.
function fundir(base: SugestaoComNota, extra: SugestaoComNota): SugestaoComNota {
  const junto = { ...base } as Record<string, unknown>;
  const deExtra = extra as unknown as Record<string, unknown>;

  for (const campo of ["titulo", "pub", "ano", "sinopse", "adulto"]) {
    if (vazio(junto[campo]) && !vazio(deExtra[campo])) junto[campo] = deExtra[campo];
  }

  junto.total = Math.max(Number(base.total) || 0, Number(extra.total) || 0);

  // A nota só existe no AniList; a capa, só uma das duas presta.
  if (!(Number(junto.nota) > 0) && Number(extra.nota) > 0) junto.nota = extra.nota;
  if (!capaQueCarrega(junto.capa)) junto.capa = capaQueCarrega(extra.capa) ?? junto.capa;

  // Listas: a maior ganha, em vez de concatenar. Somar os gêneros dos dois
  // catálogos daria oito rótulos numa linha que mostra três, e somar os
  // títulos alternativos encheria a busca de sinônimos.
  for (const campo of ["generos", "altTitles"]) {
    const a = Array.isArray(junto[campo]) ? (junto[campo] as unknown[]) : [];
    const b = Array.isArray(deExtra[campo]) ? (deExtra[campo] as unknown[]) : [];
    if (b.length > a.length) junto[campo] = b;
  }

  // Os ids se somam: é o que faz a obra ser reconhecida na próxima busca, e
  // o que a tabela `midias` vai gravar.
  junto.ids = { ...(extra.ids ?? {}), ...(base.ids ?? {}) };

  return junto as unknown as SugestaoComNota;
}

// ---------- a ORDEM não é mexida aqui, de propósito ----------
// A tentação é rebaixar quem fica sem capa e sem contagem — a assinatura do
// derivado (doujinshi, "Book Version") que o `order[relevance]` do MangaDex
// empurra para o topo. Fica de fora porque reordenar é uma decisão sobre o
// que a pessoa procurava, e esta função não sabe isso: ela só sabe quem tem
// qual campo preenchido. E às vezes o derivado É o que se quer.
export function mesclarSugestoes(
  listas: readonly (readonly SugestaoComNota[] | null | undefined)[],
  limite = 5,
  porTitulo = false
): SugestaoComNota[] {
  const porChave = new Map<string, { sug: SugestaoComNota }>();
  const ordem: { sug: SugestaoComNota }[] = [];

  for (const lista of listas) {
    for (const sug of Array.isArray(lista) ? lista : []) {
      if (!sug || !sug.titulo) continue;

      const chaves = chavesDe(sug, porTitulo);
      const jaVista = chaves.map((k) => porChave.get(k)).find(Boolean);

      if (jaVista) {
        const fundido = fundir(jaVista.sug, sug);
        jaVista.sug = fundido;
        // As chaves do registro novo passam a apontar para o fundido — sem
        // isto, uma terceira entrada que casasse só pelo id do MangaDex
        // entraria como obra separada.
        for (const k of chavesDe(fundido, porTitulo)) porChave.set(k, jaVista);
        continue;
      }

      const entrada = { sug };
      ordem.push(entrada);
      for (const k of chaves) porChave.set(k, entrada);
    }
  }

  return ordem.map((e) => e.sug).slice(0, limite);
}
