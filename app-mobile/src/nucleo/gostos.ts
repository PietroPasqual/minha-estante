import { generosMaisLidos, generosMelhorAvaliados } from "@/nucleo/estatisticas";
import { generoDoAniList, generoDoTmdb } from "@/nucleo/generos";
import { normalizar, type NomeDeTipo } from "@/nucleo/tipos";
import { indiceDaEstante } from "@/nucleo/vinculo";

// ---------- o que dá para dizer sobre o gosto de alguém (Passo 9g, ADR 0033) ----------
// Porte de `lib/gostos.js`, conferido por vetor. A recomendação não
// adivinha: lê o que a pessoa já fez e diz em voz alta a regra que usou.
// "Porque você avaliou bem obras de Fantasia" só aparece se foi ISSO que
// ordenou a lista — a frase é a regra escrita, e viaja colada no item.
//
// Os sinais, do mais forte ao mais fraco:
//
//   semente    uma obra SUA com nota 8 ou mais, vinculada ao catálogo:
//              "quem gostou desta, gostou daquelas";
//   escolhido  o gênero que a pessoa marcou à mão (quem acabou de chegar);
//   notas      gênero com média 8 ou mais e nota SUFICIENTE (três obras);
//   estante    gênero que se repete na estante, sem nota bastante. Diz
//              menos, e a frase diz menos também.
//
// Sem nenhum, não há recomendação — e a tela convida a escolher.
export type ObraDoGosto = {
  id: string;
  name: string;
  tipo?: string | null;
  rating?: number | null;
  tags?: readonly string[] | null;
  midiaId?: string | null;
};

export type BaseDoGenero = "escolhido" | "notas" | "estante";
export type GeneroParaVoce = { genero: string; motivo: string; base: BaseDoGenero };

// Dois gêneros viram pergunta: com um, a seção inteira é do mesmo gênero;
// com três, são três consultas ao catálogo por abertura.
export const QUANTOS_GENEROS = 2;
// Duas obras não são um gosto, são duas obras.
const MINIMO_NA_ESTANTE = 2;
// Abaixo de 8, "gostei" vira força de expressão.
export const NOTA_DE_SEMENTE = 8;
// Duas sementes: a lista final tem oito lugares.
export const QUANTAS_SEMENTES = 2;

export function generosParaVoce(
  obras: readonly ObraDoGosto[] | null | undefined,
  escolhidos: readonly (string | null | undefined)[] | null | undefined = [],
  quantos = QUANTOS_GENEROS
): GeneroParaVoce[] {
  // O que a pessoa escolheu vem primeiro, e sem concorrência: ela acabou de
  // dizer o que quer.
  const marcados = (escolhidos ?? []).filter((g): g is string => Boolean(g));
  if (marcados.length) {
    return marcados.slice(0, quantos).map((genero) => ({
      genero,
      motivo: `Porque você escolheu ${genero}`,
      base: "escolhido",
    }));
  }

  const avaliados = generosMelhorAvaliados(obras, Number.POSITIVE_INFINITY);
  const porNota = avaliados.filter((g) => (g.media ?? 0) >= NOTA_DE_SEMENTE);
  if (porNota.length) {
    return porNota.slice(0, quantos).map((g) => ({
      genero: g.genero,
      motivo: `Porque você avaliou bem obras de ${g.genero}`,
      base: "notas",
    }));
  }

  // Sem nota suficiente, sobra a contagem, e a frase muda junto. O gênero
  // avaliado sem sinal positivo não volta por aqui. E são os cinco
  // primeiros da contagem (o limite padrão do `generosMaisLidos`), como na
  // web, mesmo quando se pedem mais.
  const semSinalPositivo = new Set(avaliados.map((g) => g.genero));
  return generosMaisLidos(obras)
    .filter((g) => g.n >= MINIMO_NA_ESTANTE && !semSinalPositivo.has(g.genero))
    .slice(0, quantos)
    .map((g) => ({
      genero: g.genero,
      motivo: `Porque você tem ${g.n} obras de ${g.genero}`,
      base: "estante",
    }));
}

// ---------- quem responde por cada tipo ----------
// O AniList entende mangá, anime e livro; o TMDB, série, dorama e filme.
export const TIPOS_RECOMENDAVEIS: readonly NomeDeTipo[] = [
  "manga",
  "anime",
  "livro",
  "serie",
  "dorama",
  "filme",
];

export type FonteDoGosto = "anilist" | "tmdb";
export const FONTE_DO_TIPO: Record<NomeDeTipo, FonteDoGosto> = {
  manga: "anilist",
  anime: "anilist",
  livro: "anilist",
  serie: "tmdb",
  dorama: "tmdb",
  filme: "tmdb",
};

// O nome que o AniList compara, o número que o TMDB compara, ou `null`
// quando a fonte não tem equivalente honesto.
export const generoNaFonteDe = (genero: string, tipo: NomeDeTipo): string | number | null =>
  FONTE_DO_TIPO[tipo] === "tmdb" ? generoDoTmdb(genero, tipo) : generoDoAniList(genero);

// ---------- e por isso o gênero se escolhe POR TIPO ----------
// Uma estante de mangá ranqueia "Sobrenatural" e "Psicológico", que o TMDB
// não tem: com os dois primeiros do ranking indo para todos os tipos, série
// e filme não perguntariam nada. Cada tipo desce o ranking até achar os que
// a fonte dele entende.
export const generosDoTipo = (
  ranking: readonly GeneroParaVoce[] | null | undefined,
  tipo: NomeDeTipo,
  quantos = QUANTOS_GENEROS
): GeneroParaVoce[] =>
  (ranking ?? []).filter((g) => g && generoNaFonteDe(g.genero, tipo) !== null).slice(0, quantos);

// As perguntas que dá para fazer, tipo a tipo (o `combinacoesParaVoce` do
// hook da web).
export type Combinacao = { g: GeneroParaVoce; tipo: NomeDeTipo };
export const combinacoesParaVoce = (
  ranking: readonly GeneroParaVoce[],
  tipos: readonly NomeDeTipo[]
): Combinacao[] => tipos.flatMap((tipo) => generosDoTipo(ranking, tipo).map((g) => ({ g, tipo })));

// Os tipos recomendáveis da estante, do mais frequente ao menos. O empate
// vai pela ordem da lista, e não pelo acaso: sem isso, a seção troca de
// tipo entre uma abertura e outra com a mesma estante.
export function tiposParaVoce(
  obras: readonly ObraDoGosto[] | null | undefined,
  max: number = TIPOS_RECOMENDAVEIS.length
): NomeDeTipo[] {
  const conta = new Map<NomeDeTipo, number>();
  for (const o of obras ?? []) {
    const tipo = (o?.tipo || "manga") as NomeDeTipo;
    if (!TIPOS_RECOMENDAVEIS.includes(tipo)) continue;
    conta.set(tipo, (conta.get(tipo) ?? 0) + 1);
  }
  return [...conta.entries()]
    .sort(
      (a, b) => b[1] - a[1] || TIPOS_RECOMENDAVEIS.indexOf(a[0]) - TIPOS_RECOMENDAVEIS.indexOf(b[0])
    )
    .slice(0, max)
    .map(([tipo]) => tipo);
}

// ---------- a semente: a obra de que você gostou ----------
// "Porque você gostou de Berserk" é uma afirmação verificável — você deu 9
// para Berserk —, e não uma dedução sobre gosto. Só entra obra COM vínculo:
// é dele que sai o id que o AniList entende.
//
// `rodada` GIRA a lista: "Trocar" com as mesmas dez obras boas pergunta por
// outras duas, em vez de repetir as mesmas com outra página.
export type Semente<T extends ObraDoGosto> = { obra: T; motivo: string; base: "semente" };

export function sementesParaVoce<T extends ObraDoGosto>(
  obras: readonly T[] | null | undefined,
  rodada = 0
): Semente<T>[] {
  const boas = (obras ?? [])
    .filter((o) => o && o.midiaId && Number(o.rating) >= NOTA_DE_SEMENTE && o.name)
    // Entre notas iguais, o id: sem desempate fixo, a semente muda entre
    // uma abertura e outra.
    .sort(
      (a, b) => Number(b.rating) - Number(a.rating) || String(a.id).localeCompare(String(b.id))
    );
  if (!boas.length) return [];
  const giro = ((rodada % boas.length) + boas.length) % boas.length;
  const giradas = [...boas.slice(giro), ...boas.slice(0, giro)];
  return giradas.slice(0, QUANTAS_SEMENTES).map((obra) => ({
    obra,
    motivo: `Porque você gostou de ${obra.name}`,
    base: "semente",
  }));
}

// ---------- a franquia, para não recomendar a mesma coisa cinco vezes ----------
// Só agrupa um prefixo SEPARADO no título ("Fate/Zero", "JoJo: Stone
// Ocean"), com quatro letras ou mais. A primeira palavra sozinha juntaria
// "O Hobbit" e "O Iluminado".
export const franquiaDe = (titulo: string | null | undefined): string => {
  const texto = String(titulo || "");
  const prefixo = normalizar(texto.split(/[/:]/)[0]);
  return prefixo.length >= 4 ? prefixo : normalizar(texto);
};

// Intercala as listas (e não concatena: concatenadas, os primeiros cards
// seriam todos da primeira pergunta) e corta a franquia repetida. O título
// vem por uma função porque o item do "Para você" é um EMBRULHO — sem dizer
// onde está o título, o corte não cortaria nada, em silêncio.
export function diversificar<T>(
  listas: readonly (readonly T[])[],
  teto = 8,
  titulo: (item: T) => string | null | undefined = (item) =>
    (item as { titulo?: string | null }).titulo
): T[] {
  const saida: T[] = [];
  const franquias = new Set<string>();
  const maior = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < maior && saida.length < teto; i++) {
    for (const lista of listas) {
      if (saida.length >= teto) break;
      const item = lista[i];
      if (!item) continue;
      const franquia = franquiaDe(titulo(item));
      if (franquia && franquias.has(franquia)) continue;
      franquias.add(franquia);
      saida.push(item);
    }
  }
  return saida;
}

// ---------- o que sai da lista, e por quê ----------
// O `itens` do hook da web: o que já está na estante (por vínculo, ou por
// nome e tipo — o tipo do PRÓPRIO item), o que a pessoa dispensou e, com o
// filtro, o que não é daquele tipo. Tudo ANTES de intercalar: cortar
// depois gastaria a vaga de um item que ia sair logo em seguida.
export type ItemParaVoce<S extends { id: string; titulo: string }> = {
  sug: S;
  motivo: string;
  tipo: NomeDeTipo;
  base: BaseDoGenero | "semente";
  genero?: string;
};

export function itensParaVoce<S extends { id: string; titulo: string }>(
  listas: readonly (readonly ItemParaVoce<S>[])[],
  obras: readonly ObraDoGosto[],
  dispensadas: readonly string[],
  filtro: NomeDeTipo | null
): ItemParaVoce<S>[] {
  const indice = indiceDaEstante(obras);
  const fora = new Set(dispensadas);
  const limpas = listas
    .filter((lista) => !filtro || lista.every((it) => it.tipo === filtro))
    .map((lista) =>
      lista.filter(
        ({ sug, tipo }) => !fora.has(String(sug.id)) && !indice.obraDe({ titulo: sug.titulo, tipo })
      )
    );
  return diversificar(limpas, undefined, (item) => item.sug.titulo);
}

// ---------- "não perguntei nada" NÃO é "não sobrou nada" ----------
// Um tipo sem gênero que a fonte entenda, e sem semente que o AniList
// responda, não fez consulta nenhuma. A tela precisa dizer isso, e não "você
// já tem (ou já dispensou)", que fala da estante da pessoa.
export function tiposSemPergunta(
  tipos: readonly NomeDeTipo[],
  combinacoes: readonly Combinacao[],
  sementes: readonly Semente<ObraDoGosto>[]
): NomeDeTipo[] {
  const comSemente = new Set(
    sementes
      .map((s) => (s.obra?.tipo || "manga") as NomeDeTipo)
      .filter((tipo) => FONTE_DO_TIPO[tipo] === "anilist")
  );
  return tipos.filter((t) => !comSemente.has(t) && !combinacoes.some((c) => c.tipo === t));
}

// ---------- os gêneros oferecidos a quem ainda não tem estante ----------
// Poucos e conhecidos, e todos existem nas duas pontas do AniList: uma
// escolha que não devolve nada seria pior que nenhuma.
export const GENEROS_PARA_COMECAR = [
  "Ação",
  "Aventura",
  "Comédia",
  "Drama",
  "Fantasia",
  "Romance",
  "Terror",
] as const;

// ---------- o que a pessoa dispensou, e o que escolheu ----------
// Guardado no aparelho e PRESO À CONTA pela chave, como na web: trocar de
// conta no mesmo telefone não mostra o gosto de quem saiu. Dispensar num
// aparelho não dispensa no outro — o custo de não precisar de tabela.
export type Preferencias = { dispensadas: string[]; generos: string[] };

export const chaveDasPreferencias = (userId: string): string => `descoberta:${userId}`;

const vazio = (): Preferencias => ({ dispensadas: [], generos: [] });
const textos = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : [];

// O que está guardado é lido como dado, e não como promessa: JSON torto, ou
// de outra forma, é "nada guardado".
export function lerPreferencias(texto: string | null | undefined): Preferencias {
  if (texto === null || texto === undefined) return vazio();
  let guardado: unknown;
  try {
    guardado = JSON.parse(texto);
  } catch {
    return vazio();
  }
  if (!guardado || typeof guardado !== "object") return vazio();
  const g = guardado as Record<string, unknown>;
  return { dispensadas: textos(g.dispensadas), generos: textos(g.generos) };
}

// Duzentas dispensadas, as mais recentes: o catálogo de seis meses atrás já
// mudou. E dois gêneros, os primeiros.
export const TETO_DE_DISPENSADAS = 200;

export const prepararPreferencias = (p: Partial<Preferencias>): Preferencias => ({
  dispensadas: (p.dispensadas ?? []).slice(-TETO_DE_DISPENSADAS),
  generos: (p.generos ?? []).slice(0, QUANTOS_GENEROS),
});
