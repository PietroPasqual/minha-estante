import { tipoDe } from "@/nucleo/tipos";

// ---------- em que volume está o capítulo (Passo 9d, ADR 0030) ----------
// Porte do que o card da web usa de `lib/volumes.js`, conferido por vetor
// (`vetores/volumes.json`). O mapa diz quais capítulos formam cada volume
// encadernado — `[{ v: 1, de: 1, ate: 4 }, { v: 2, de: 5, ate: 10 }]` —,
// porque volume não tem tamanho fixo. Em série, dorama e anime a mesma
// forma vale para temporada ("a temporada 2 vai do episódio 13 ao 24").
//
// O app só LÊ o mapa: quem o preenche ainda é a web. O editor (`deTexto`,
// `paraTexto`, `faixaDe`, `problemas`, o mapa do MangaDex) fica para o
// passo que editar volumes.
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
  temporada: { um: "Temporada", plural: "Temporadas", selo: (n: number) => `T${n}` },
  volume: { um: "Volume", plural: "Volumes", selo: (n: number) => `vol. ${n}` },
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
