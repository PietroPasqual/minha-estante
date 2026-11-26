import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import {
  FONTE_DO_TIPO,
  generoNaFonteDe,
  type Combinacao,
  type ItemParaVoce,
  type ObraDoGosto,
  type Semente,
} from "@/nucleo/gostos";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { registrar } from "@/seguranca/logger";

// ---------- as duas famílias de pergunta (Passo 9g, ADR 0033) ----------
// O meio do `useParaVoce` da web, sem React, para o teste chamar direto:
//
//   1. SEMENTE — "quem gostou de Berserk também gostou de...", a partir das
//      obras que VOCÊ avaliou bem. Precisa do id do AniList de cada uma.
//   2. GÊNERO — "bem avaliadas de Fantasia", na fonte que cobre cada tipo.
//
// As duas em paralelo, e CADA consulta cai sozinha: um id de semente velho
// (o AniList responde 404) não leva a lista inteira, nem as sugestões por
// gênero, que estavam boas.
export const POR_VEZ = 12;

export type FontesDoParaVoce = {
  idsDoAniList(midiaIds: string[]): Promise<Map<string, number>>;
  parecidasCom(
    anilistId: number,
    tipo: NomeDeTipo,
    limite: number,
    pagina: number
  ): Promise<SugestaoComNota[]>;
  popularesPorGenero(
    genero: string,
    tipo: NomeDeTipo,
    limite: number,
    pagina: number
  ): Promise<SugestaoComNota[]>;
  popularesPorGeneroTmdb(
    generoId: number,
    tipo: NomeDeTipo,
    limite: number,
    pagina: number
  ): Promise<SugestaoComNota[]>;
  // segundos de pausa que o AniList pediu (o 429)
  espera(): number;
};

export type Item = ItemParaVoce<SugestaoComNota>;
type Consulta = { itens: Item[]; caiu: boolean };

// A queda é REGISTRADA, e não engolida: "tudo falhou" e "não sobrou nada"
// são coisas diferentes na tela.
const protegida = (promessa: Promise<Item[]>): Promise<Consulta> =>
  promessa.then(
    (itens) => ({ itens, caiu: false }),
    (erro: unknown) => {
      registrar.aviso("uma consulta do Para você caiu", erro);
      return { itens: [], caiu: true };
    }
  );

async function candidatosDeSemente(
  sementes: readonly Semente<ObraDoGosto>[],
  quantos: number,
  pagina: number,
  fontes: FontesDoParaVoce
): Promise<Consulta[]> {
  if (!sementes.length) return [];
  let ids: Map<string, number>;
  try {
    ids = await fontes.idsDoAniList(sementes.map((s) => s.obra.midiaId ?? ""));
  } catch (erro) {
    // Esta família cai inteira — só ela: o gênero não depende de vínculo.
    registrar.aviso("não deu para ler o vínculo das sementes", erro);
    return [{ itens: [], caiu: true }];
  }
  const uteis = sementes
    .map((s) => ({
      ...s,
      anilistId: ids.get(s.obra.midiaId ?? ""),
      tipo: (s.obra.tipo || "manga") as NomeDeTipo,
    }))
    // Semente só onde o AniList responde: série e filme seguem pelo gênero.
    .filter(
      (s): s is typeof s & { anilistId: number } =>
        Boolean(s.anilistId) && FONTE_DO_TIPO[s.tipo] === "anilist"
    );
  return Promise.all(
    uteis.map((s) =>
      protegida(
        fontes
          .parecidasCom(s.anilistId, s.tipo, quantos, pagina)
          .then((lista) =>
            lista.map((sug): Item => ({ sug, motivo: s.motivo, tipo: s.tipo, base: "semente" }))
          )
      )
    )
  );
}

// Só chega aqui gênero que a fonte conhece (o `generosDoTipo` filtrou); a
// guarda repete a mesma pergunta para não depender disso.
async function porFonteDoTipo(
  genero: string,
  tipo: NomeDeTipo,
  quantos: number,
  pagina: number,
  fontes: FontesDoParaVoce
): Promise<SugestaoComNota[]> {
  const alvo = generoNaFonteDe(genero, tipo);
  if (alvo === null) return [];
  return FONTE_DO_TIPO[tipo] === "tmdb"
    ? fontes.popularesPorGeneroTmdb(Number(alvo), tipo, quantos, pagina)
    : fontes.popularesPorGenero(String(alvo), tipo, quantos, pagina);
}

const candidatosDeGenero = (
  combinacoes: readonly Combinacao[],
  quantos: number,
  pagina: number,
  fontes: FontesDoParaVoce
): Promise<Consulta[]> =>
  Promise.all(
    combinacoes.map(({ g, tipo }) =>
      protegida(
        porFonteDoTipo(g.genero, tipo, quantos, pagina, fontes).then((lista) =>
          lista.map((sug): Item => ({
            sug,
            motivo: g.motivo,
            genero: g.genero,
            tipo,
            base: g.base,
          }))
        )
      )
    )
  );

export type RespostaDoParaVoce = { listas: Item[][]; erro: boolean; espera: number };

export async function consultarParaVoce(
  {
    sementes,
    combinacoes,
    rodada,
  }: {
    sementes: readonly Semente<ObraDoGosto>[];
    combinacoes: readonly Combinacao[];
    rodada: number;
  },
  fontes: FontesDoParaVoce
): Promise<RespostaDoParaVoce> {
  // A mesma página para as duas famílias: "Trocar" troca tudo.
  const familias = await Promise.all([
    candidatosDeSemente(sementes, POR_VEZ, rodada + 1, fontes),
    candidatosDeGenero(combinacoes, POR_VEZ, rodada + 1, fontes),
  ]);
  // Semente primeiro: a intercalação segue a ordem das listas, e o card
  // mais forte abre a seção.
  const consultas = familias.flat();
  const listas = consultas.map((c) => c.itens);
  const temCandidato = listas.some((l) => l.length > 0);
  return {
    listas,
    // Erro só quando não sobrou NADA: com uma fonte de pé, a pessoa vê a
    // lista dela, e "não foi possível" ao lado de seis cards seria mentira.
    erro: consultas.some((c) => c.caiu) && !temCandidato,
    espera: fontes.espera(),
  };
}
