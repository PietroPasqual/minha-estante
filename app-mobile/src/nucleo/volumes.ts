import { tipoDe } from "@/nucleo/tipos";

// ---------- em que volume está o capítulo (Passo 9d, ADR 0030) ----------
// Porte do que o card da web usa de `lib/volumes.js`, conferido por vetor
// (`vetores/volumes.json`). O mapa diz quais capítulos formam cada volume
// encadernado — `[{ v: 1, de: 1, ate: 4 }, { v: 2, de: 5, ate: 10 }]` —,
// porque volume não tem tamanho fixo. Em série, dorama e anime a mesma
// forma vale para temporada ("a temporada 2 vai do episódio 13 ao 24").
//
// Desde o Passo 9h (ADR 0034) o app também EDITA o mapa: o texto que se
// digita, os avisos, as famílias de cada tipo e o mapa pronto do MangaDex,
// todos no mesmo vetor.
export type Faixa = { v: number; de: number; ate: number };

// O `isFinite` global da web converte antes de conferir: número escrito
// como texto passa, e `null` vale 0. `Number.isFinite(Number(x))` é a
// mesma conta, sem a coerção implícita.
const finito = (x: unknown): boolean => Number.isFinite(Number(x));

// Ordena pelo capítulo inicial (empate: o volume menor primeiro) e joga
// fora o que não faz sentido. Não conserta sobreposição: isso é decisão de
// quem digitou.
export function normalizar(mapa: readonly unknown[] | null | undefined): Faixa[] {
  return ((mapa ?? []) as (Faixa | null | undefined)[])
    .filter(
      (f): f is Faixa =>
        Boolean(f) &&
        finito(f?.v) &&
        finito(f?.de) &&
        finito(f?.ate) &&
        Number(f?.ate) >= Number(f?.de)
    )
    .sort((a, b) => Number(a.de) - Number(b.de) || Number(a.v) - Number(b.v));
}

// ---------- o mapa que o aparelho guarda ----------
// O CHECK `obras_volumes_forma_check` já exige objetos com `v`, `de` e
// `ate` numéricos; a descida não confia, e só guarda faixa de NÚMERO — o
// `normalizar` da web aceitaria "30" escrito como texto, e o aparelho
// guardaria texto onde a tela espera número. Depois, a ordem e o descarte
// da web, e só os três campos.
export const faixasDoMapa = (valor: unknown): Faixa[] =>
  Array.isArray(valor)
    ? normalizar(
        valor.filter(
          (f: unknown) =>
            typeof f === "object" &&
            f !== null &&
            ["v", "de", "ate"].every((k) => typeof (f as Record<string, unknown>)[k] === "number")
        )
      ).map(({ v, de, ate }) => ({ v, de, ate }))
    : [];

// Em que volume está o capítulo. null quando não há mapa, quando o
// capítulo é anterior ao primeiro volume, ou quando cai num buraco.
export function volumeDe(mapa: readonly unknown[] | null | undefined, capitulo: unknown) {
  const cap = Number(capitulo);
  if (!Number.isFinite(cap)) return null;
  const faixa = normalizar(mapa).find((f) => cap >= Number(f.de) && cap <= Number(f.ate));
  return faixa ? faixa.v : null;
}

// Como chamar a faixa em cada tipo. Isto NÃO substitui a coluna
// `temporada`: aquela diz "esta entrada É a 2ª temporada".
export const ROTULOS = {
  temporada: {
    um: "Temporada",
    oUm: "a temporada",
    plural: "Temporadas",
    formato: "temporada:primeiro-último",
    exemplo: "1:1-12, 2:13-24",
    selo: (n: number) => `T${n}`,
  },
  volume: {
    um: "Volume",
    oUm: "o volume",
    plural: "Volumes",
    formato: "volume:primeiro-último",
    exemplo: "1:1-4, 2:5-10, 3:11-18",
    selo: (n: number) => `vol. ${n}`,
  },
} as const;

export const rotuloDe = (tipo: string | null | undefined) =>
  tipoDe({ tipo }).temporadas ? ROTULOS.temporada : ROTULOS.volume;

// ---------- o selo do card ----------
// O da web (`Card.jsx`): o volume do capítulo atual, com o nome do tipo.
// Some quando a obra tem `temporada`: ali a entrada JÁ é uma temporada só,
// e mostrar as duas coisas se contradiria.
export function seloDoVolume(obra: {
  tipo?: string | null;
  chapter?: number | null;
  volumes?: readonly unknown[] | null;
  temporada?: number | null;
}): string | null {
  if (obra.temporada) return null;
  const v = volumeDe(obra.volumes, obra.chapter);
  return v === null ? null : rotuloDe(obra.tipo).selo(v);
}

// ---------- a temporada só entra em quem tem temporada ----------
// A regra do `posicaoEmTexto` da web (`lib/lendoAgora.js`): a pergunta é ao
// TIPO, não ao valor. Uma obra que trocou de tipo pode ter ficado com
// `temporada` preenchida, e "T2 · 130 pág." seria lixo de banco na tela.
export const prefixoDaTemporada = (obra: {
  tipo?: string | null;
  temporada?: number | null;
}): string => (tipoDe(obra).temporadas && obra.temporada ? `T${obra.temporada} · ` : "");

// ---------- o editor do mapa (Passo 9h, ADR 0034) ----------
// O texto compacto, do jeito que se lê na lombada: "1:1-4, 2:5-10". Aceita
// volume de um capítulo só ("4:19") e ponto e vírgula ou quebra de linha
// no lugar da vírgula. O que não casa com a forma é descartado — o campo
// avisa pelo resumo ("2 volumes, até o capítulo 10") que algo ficou de
// fora.
const LINHA = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*$/;

export function deTexto(txt: unknown): Faixa[] {
  if (!txt || typeof txt !== "string") return [];
  return txt
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => {
      const m = LINHA.exec(p);
      if (!m) return [];
      const de = parseFloat(m[2] as string);
      const ate = m[3] === undefined ? de : parseFloat(m[3]);
      return [{ v: parseFloat(m[1] as string), de, ate }];
    });
}

export const paraTexto = (mapa: readonly Faixa[] | null | undefined): string =>
  (mapa ?? [])
    .map(({ v, de, ate }) => (de === ate ? `${v}:${de}` : `${v}:${de}-${ate}`))
    .join(", ");

// A faixa de um volume, para o atalho "terminei o volume 6".
export function faixaDe(
  mapa: readonly unknown[] | null | undefined,
  volume: unknown
): Faixa | null {
  const v = Number(volume);
  return normalizar(mapa).find((f) => f.v === v) ?? null;
}

export const totalDeVolumes = (mapa: readonly unknown[] | null | undefined): number =>
  normalizar(mapa).length;

export function ultimoCapitulo(mapa: readonly unknown[] | null | undefined): number | null {
  const n = normalizar(mapa);
  return n.length ? Math.max(...n.map((f) => Number(f.ate))) : null;
}

// O que vale um aviso, em frases prontas. Buraco entre volumes NÃO entra:
// ter só parte da coleção mapeada é uso legítimo.
export function problemas(mapa: readonly unknown[] | null | undefined): string[] {
  const lista = normalizar(mapa);
  const avisos: string[] = [];
  const repetidos = new Set<number>();
  const vistos = new Set<number>();
  for (const { v } of lista) {
    if (vistos.has(v)) repetidos.add(v);
    vistos.add(v);
  }
  if (repetidos.size) {
    avisos.push(
      `Volume ${[...repetidos].sort((a, b) => a - b).join(", ")} aparece mais de uma vez.`
    );
  }
  for (let i = 1; i < lista.length; i++) {
    const ant = lista[i - 1] as Faixa;
    const at = lista[i] as Faixa;
    if (at.de <= ant.ate) {
      avisos.push(`Volumes ${ant.v} e ${at.v} se sobrepõem no capítulo ${at.de}.`);
      break; // um aviso basta; a pessoa conserta e vê o próximo
    }
  }
  return avisos;
}

// ---------- de que ASSUNTO o mapa é, em cada tipo ----------
// "1:1-12, 2:13-24" como TEMPORADA de uma série vira mapa de VOLUMES se o
// tipo passar a mangá: mesmo texto, outro significado. Mangá -> livro é a
// mesma família; filme não tem família (conta-se em minutos).
export type FamiliaDoMapa = "temporada" | "volume" | null;
export const familiaDoMapa = (tipo: string | null | undefined): FamiliaDoMapa => {
  const t = tipoDe({ tipo });
  if (t.minutos) return null;
  return t.temporadas ? "temporada" : "volume";
};

// ---------- o mapa pronto do MangaDex ----------
// A rota `/manga/{id}/aggregate`. Três armadilhas da resposta real: os
// capítulos vêm em ordem decrescente (é mínimo e máximo, não primeiro e
// último), a chave "none" existe nos dois níveis, e sem nada a API devolve
// `[]` no lugar de `{}`.
export function mapaDoAggregate(agg: unknown): Faixa[] {
  const volumes = (agg as { volumes?: unknown } | null | undefined)?.volumes;
  if (!volumes || typeof volumes !== "object" || Array.isArray(volumes)) return [];
  const faixas: Faixa[] = [];
  for (const [chaveVol, dados] of Object.entries(volumes as Record<string, unknown>)) {
    const v = parseFloat(chaveVol);
    if (!Number.isFinite(v)) continue; // "none"
    const caps = ((dados as { chapters?: unknown } | null)?.chapters ?? {}) as Record<
      string,
      unknown
    >;
    const numeros = Object.keys(caps)
      .map(parseFloat)
      .filter((n) => Number.isFinite(n));
    if (!numeros.length) continue;
    faixas.push({ v, de: Math.min(...numeros), ate: Math.max(...numeros) });
  }
  return normalizar(faixas);
}
