import { idDeLink, idExterno, soPreenchidos } from "@/nucleo/catalogo/ids";
import { limpar } from "@/nucleo/catalogo/sinopse";
import { capaQueCarrega } from "@/nucleo/catalogo/mesclar";
import type { EstadoDePublicacao, Sugestao } from "@/nucleo/catalogo/tipos";
import { normalizar } from "@/nucleo/tipos";

const IDIOMAS = ["pt-br", "pt", "en"];

type Atributos = Record<string, unknown>;

function descricaoMangaDex(mapa: unknown): string {
  if (!mapa || typeof mapa !== "object") return "";
  const m = mapa as Record<string, unknown>;
  for (const lang of IDIOMAS) if (typeof m[lang] === "string" && m[lang]) return m[lang] as string;
  const primeira = Object.values(m).find((v) => typeof v === "string" && v.trim());
  return (primeira as string) || "";
}

type Candidato = { lang: string; texto: string; principal?: boolean };

// O MangaDex guarda o título principal no idioma ORIGINAL e o resto em
// `altTitles`. Os dois entram no mesmo conjunto: o principal pode perder a
// escolha, e se ele saísse da lista de alternativos a busca por ele
// deixaria de funcionar.
function candidatosDeTitulo(a: Atributos): Candidato[] {
  const lista: Candidato[] = [];
  for (const [lang, t] of Object.entries((a.title as Record<string, unknown>) ?? {})) {
    if (typeof t === "string" && t.trim()) lista.push({ lang, texto: t.trim(), principal: true });
  }
  for (const item of Array.isArray(a.altTitles) ? (a.altTitles as Record<string, unknown>[]) : []) {
    for (const [lang, t] of Object.entries(item ?? {})) {
      if (typeof t === "string" && t.trim()) lista.push({ lang, texto: t.trim() });
    }
  }
  return lista;
}

// `normalizar` joga fora tudo que não é a-z0-9, então "외모지상주의" vira
// string VAZIA — e `"berserk".startsWith("")` é verdadeiro, o que fazia todo
// título em coreano pontuar como se fosse o que foi digitado. Cair para o
// texto cru em minúsculas resolve: aí "외모지상주의" se compara consigo.
const chave = (s: string | null | undefined): string =>
  normalizar(s) ||
  String(s ?? "")
    .trim()
    .toLowerCase();

// ---------- ganha o título que se parece com O QUE FOI DIGITADO ----------
// Consulta real de "Lookism": `title: { "ko-ro": "Oemo Jisangjuui" }` e
// `altTitles: [{ en: "Lookism" }, …]`. Pegar o principal mostrava a obra
// certa com um nome que a pessoa não reconhece, ao lado de um spin-off que
// ela reconhece — numa lista de escolha, isso faz escolher errado.
//
// Português não tem preferência aqui, ao contrário da sinopse: quem procura
// em português digita o nome que conhece, e a primeira regra já resolve.
export function melhorTitulo(a: Atributos, termo = ""): string {
  const lista = candidatosDeTitulo(a);
  if (lista.length === 0) return "";

  const alvo = chave(termo);
  const principal = lista.find((c) => c.principal) ?? (lista[0] as Candidato);
  if (!alvo) return (lista.find((c) => c.lang === "en") ?? principal).texto;

  const nota = (c: Candidato): number => {
    const n = chave(c.texto);
    if (!n) return 0;
    if (n === alvo) return 4; // é exatamente o que digitou
    if (n.startsWith(alvo) || alvo.startsWith(n)) return 3; // digitou pela metade
    if (n.includes(alvo)) return 2; // está lá dentro
    if (c.lang === "en") return 1; // o nome pelo qual circula
    return 0;
  };

  // Em empate o primeiro vence, e a ordem é: principal, depois os
  // alternativos na ordem da API.
  let melhor = principal;
  let melhorNota = nota(principal);
  for (const c of lista) {
    const n = nota(c);
    if (n > melhorNota) {
      melhor = c;
      melhorNota = n;
    }
  }
  return melhor.texto;
}

function outrosTitulos(candidatos: readonly Candidato[], escolhido: string): string[] {
  const vistos = new Set([escolhido.toLowerCase()]);
  const saida: string[] = [];
  for (const { texto } of candidatos) {
    const s = texto.trim();
    if (!s || vistos.has(s.toLowerCase())) continue;
    vistos.add(s.toLowerCase());
    saida.push(s);
  }
  return saida;
}

const ESTADO: Record<string, EstadoDePublicacao> = {
  completed: "finalizada",
  ongoing: "lancamento",
  hiatus: "pausada",
  cancelled: "pausada",
};

export type MetaDoMangaDex = {
  fonte: "mangadex";
  titulo: string;
  altTitles: string[];
  sinopse: string;
  generos: string[];
  ano: number | null;
  temporada: null;
  adulto: boolean;
  ids: Record<string, string>;
};

export function doMangaDex(m: Record<string, unknown> | null, termo = ""): MetaDoMangaDex {
  const a = ((m?.attributes as Atributos) ?? {}) as Atributos;
  const candidatos = candidatosDeTitulo(a);
  const titulo = melhorTitulo(a, termo);
  const links = (a.links as Record<string, unknown>) ?? {};

  // Só o grupo "genre". O MangaDex também tem "theme", "format" e "content",
  // que são outra coisa — misturar tudo encheria a tela de rótulo sem eixo
  // comum com os `genres` do AniList.
  const generos = (Array.isArray(a.tags) ? (a.tags as Record<string, unknown>[]) : [])
    .filter((t) => (t?.attributes as Atributos)?.group === "genre")
    .map((t) => {
      const nome = (t.attributes as Atributos).name as Record<string, unknown> | undefined;
      return (nome?.en as string) || (Object.values(nome ?? {})[0] as string) || "";
    })
    .filter(Boolean);

  return {
    fonte: "mangadex",
    titulo,
    altTitles: outrosTitulos(candidatos, titulo),
    sinopse: limpar(descricaoMangaDex(a.description)),
    generos,
    ano: (a.year as number) || null,
    temporada: null, // o MangaDex não tem esse dado
    adulto: a.contentRating === "erotica" || a.contentRating === "pornographic",
    ids: soPreenchidos({
      mangadex: idExterno(m?.id),
      anilist: idDeLink(links.al),
      mal: idDeLink(links.mal),
      mangaupdates: idDeLink(links.mu),
    }),
  };
}

// A capa nasce já filtrada: o `uploads.mangadex.org` devolve um cartão de
// aviso quando a imagem é pedida de outro domínio (ver `capaQueCarrega`).
function capaDaResposta(m: Record<string, unknown>): string | null {
  const rels = Array.isArray(m.relationships) ? (m.relationships as Record<string, unknown>[]) : [];
  const cov = rels.find((r) => r.type === "cover_art");
  const arquivo = (cov?.attributes as Atributos)?.fileName;
  if (typeof arquivo !== "string" || !arquivo) return null;
  return capaQueCarrega(`https://uploads.mangadex.org/covers/${String(m.id)}/${arquivo}.256.jpg`);
}

// O metadado (sinopse, gêneros, títulos alternativos, ids externos) já vem
// nesta MESMA resposta. Não há requisição nova aqui.
export function lerBuscaMangaDex(resposta: unknown, termo = ""): Sugestao[] {
  const envelope = (resposta ?? {}) as { data?: unknown };
  const lista = Array.isArray(envelope.data) ? (envelope.data as Record<string, unknown>[]) : [];

  return lista.map((m) => {
    const meta = doMangaDex(m, termo);
    const a = (m.attributes as Atributos) ?? {};
    return {
      id: String(m.id),
      titulo: meta.titulo || termo,
      total: parseFloat(String(a.lastChapter)) || 0,
      pub: ESTADO[String(a.status)] ?? "lancamento",
      capa: capaDaResposta(m),
      ano: meta.ano,
      sinopse: meta.sinopse,
      generos: meta.generos,
      altTitles: meta.altTitles,
      adulto: meta.adulto,
      ids: meta.ids,
    };
  });
}
