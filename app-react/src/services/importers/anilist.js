import { anilistFetch, ESTADO_ANILIST } from "../capitulosService";

// ---------- Importador: AniList ----------
// Lê a lista pública de alguém pelo @ e devolve ENTRADAS no formato do
// lib/importar.js. Não grava nada, não fala com o Supabase e não decide
// o que é duplicata — só traduz o que o AniList devolve.
//
// Sem OAuth: `MediaListCollection` atende por username para lista
// pública, que é o caso de quase todo mundo. Lista fechada devolve erro,
// e ele vira uma frase em português lá embaixo.

// 30 segundos, e não os 8 do resto do app. A resposta aqui é a lista
// INTEIRA com capa e título em três idiomas — 500 obras passam de
// 300KB, e no celular isso não cabe em oito segundos. É o mesmo motivo
// pelo qual `anilistFetch` ganhou o parâmetro.
const ESPERA = 30000;

// `score(format: POINT_10_DECIMAL)` faz o próprio AniList converter: sem
// isso a nota vem na escala que a PESSOA escolheu lá (0-100, 0-5, 0-3, e
// até carinhas), e um 85 chegaria como nota 85 numa coluna que aceita 10.
//
// `progressVolumes` não é pedido de propósito: a estante conta capítulo,
// e quem só marcou volume no AniList tem progresso 0 em capítulo. Chutar
// "volume × 9" seria inventar um número que a pessoa nunca disse.
//
// ---------- `genres` estava faltando, e por isso a tag sumia ----------
// O dono relatou que a importação não trazia tag nenhuma. Não era
// mapeamento perdido no caminho: o campo nunca era PEDIDO — `genres` não
// aparecia uma vez sequer neste arquivo, e o AniList só devolve o que a
// consulta seleciona.
//
// É o mesmo campo, no mesmo tipo `Media`, que a consulta do catálogo
// (capitulosService.js, CAMPOS_SUGESTAO) já pede e que a lista de
// sugestões já usa em produção — não precisa de OAuth nem de chave.
//
// `tags { … }` do AniList continua de fora, e não é esquecimento: lá
// "tags" são centenas de rótulos comunitários com nota de relevância e
// marca de spoiler ("Male Protagonist", "Time Skip"), o que despejaria
// dezenas de rótulos por obra na estante de quem só queria gênero.
// `genres` é a lista FECHADA de 18, que é justamente a que o
// lib/generos.js sabe traduzir.
const CONSULTA = `query ($u: String, $t: MediaType) {
  MediaListCollection(userName: $u, type: $t) {
    lists {
      entries {
        status
        progress
        score(format: POINT_10_DECIMAL)
        notes
        media {
          id
          type
          format
          chapters
          episodes
          status
          title { english romaji native }
          coverImage { large }
          genres
        }
      }
    }
  }
}`;

// ANIME é sempre anime. Filme (format MOVIE) NÃO vira `filme` aqui: o
// tipo filme guarda MINUTOS na coluna `chapter` (ver TIPOS.filme.minutos),
// e o progresso que o AniList dá é "1 episódio assistido" — que viraria
// um filme de 1 minuto na estante.
//
// ---------- NOVEL continua virando livro, e agora há uma ressalva ----------
// A justificativa era "mesma unidade (capítulo), prateleira certa". A
// prateleira continua certa; a unidade não é mais a mesma. `TIPOS.livro`
// passou a contar PÁGINA (decisão do dono, ver helpers.js), e o que o
// AniList dá de light novel é CAPÍTULO.
//
// Ou seja: uma light novel importada com 120 capítulos entra mostrando
// "pág. 120". O número não é lixo — é o progresso real da pessoa, com o
// rótulo errado —, e ela consegue corrigir no formulário.
//
// Não mexi nisso de propósito, porque as três saídas são decisão de
// produto e nenhuma é obviamente certa:
//
//   deixar como está   o número certo com o rótulo errado
//   zerar a contagem   sem número, sem mentira, e perde o progresso
//   NOVEL → manga      unidade certa, prateleira errada (é o que o MOVIE
//                      logo acima faz: preferiu o tipo que mantém o
//                      número com sentido)
//
// Fica anotado para o dono escolher em vez de eu escolher por ele.
function tipoDe(media) {
  if (!media) return "manga";
  if (media.type === "ANIME") return "anime";
  return media.format === "NOVEL" ? "livro" : "manga";
}

function entradaDe(e) {
  const m = (e && e.media) || {};
  const t = m.title || {};
  const titulo = t.english || t.romaji || t.native;
  if (!titulo) return null;

  const tipo = tipoDe(m);
  const total = tipo === "anime" ? m.episodes : m.chapters;

  return {
    fonte: "anilist",
    idExterno: m.id ? String(m.id) : null,
    titulo,
    // Todos os nomes pelos quais a obra pode já estar na estante. É o que
    // impede "Demon Slayer" de entrar em cima de "Kimetsu no Yaiba".
    titulos: [t.english, t.romaji, t.native].filter(Boolean),
    tipo,
    statusExterno: e.status,
    progresso: e.progress,
    total,
    nota: e.score,
    pub: ESTADO_ANILIST[m.status] || null,
    capa: (m.coverImage && m.coverImage.large) || null,
    notas: e.notes || "",
    // Em inglês, como o AniList devolve. Quem traduz é o lib/importar.js,
    // pelo mesmo caminho que a tela de cadastro já usa — traduzir aqui
    // faria o importador ter a sua própria ideia do que é "Slice of Life".
    generos: Array.isArray(m.genres) ? m.genres.filter(Boolean) : [],
  };
}

// ---------- Erros que a pessoa entende ----------
// "GraphQL error: User not found" na tela não ajuda ninguém. Cada caso
// que dá para reconhecer vira uma frase que diz o que FAZER.
function erroDoAniList(erros) {
  const msg = ((erros && erros[0] && erros[0].message) || "").toLowerCase();
  if (msg.includes("not found")) return "Esse usuário não existe no AniList. Confira o @.";
  if (msg.includes("private")) {
    return "A lista desse usuário está privada no AniList. Só listas públicas podem ser lidas.";
  }
  return "O AniList não respondeu como esperado. Tente de novo daqui a pouco.";
}

// Uma consulta por tipo: o AniList separa MANGA de ANIME em coleções
// diferentes, e quem acompanha os dois tem duas listas.
async function colecao(usuario, tipo) {
  const res = await anilistFetch(CONSULTA, { u: usuario, t: tipo }, ESPERA);

  // null = o porteiro dos 429 barrou antes de sair. Não é "usuário não
  // existe", e dizer isso faria a pessoa conferir o @ que está certo.
  if (!res) throw new Error("O AniList pediu uma pausa. Tente de novo daqui a pouco.");
  if (!res.ok) throw new Error("O AniList não respondeu. Tente de novo daqui a pouco.");

  const j = await res.json();
  if (j && j.errors && j.errors.length) throw new Error(erroDoAniList(j.errors));

  const listas =
    (j && j.data && j.data.MediaListCollection && j.data.MediaListCollection.lists) || [];
  return listas.flatMap((l) => (l && l.entries) || []);
}

export async function lerLista(usuario) {
  const nome = String(usuario || "")
    .trim()
    .replace(/^@/, "");
  if (!nome) throw new Error("Escreva o @ da conta no AniList.");

  // As duas ao mesmo tempo: são independentes, e uma de cada vez dobra a
  // espera de quem acompanha mangá E anime.
  //
  // `allSettled` e não `all`: quem só tem lista de anime recebe erro na
  // de mangá, e derrubar tudo por causa disso deixaria a pessoa sem nada
  // — quando metade já basta.
  const [mangas, animes] = await Promise.allSettled([
    colecao(nome, "MANGA"),
    colecao(nome, "ANIME"),
  ]);

  if (mangas.status === "rejected" && animes.status === "rejected") throw mangas.reason;

  const brutas = [
    ...(mangas.status === "fulfilled" ? mangas.value : []),
    ...(animes.status === "fulfilled" ? animes.value : []),
  ];

  // A MESMA entrada aparece duas vezes quando a pessoa usa lista
  // personalizada no AniList: uma na lista do status, outra na
  // personalizada. Sem esta parte a prévia mostraria a obra repetida.
  const vistos = new Set();
  const entradas = [];
  for (const e of brutas) {
    const entrada = entradaDe(e);
    if (!entrada) continue;
    const chave = entrada.idExterno || entrada.titulo;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    entradas.push(entrada);
  }

  if (!entradas.length) throw new Error("Não há obras nessa lista do AniList.");
  return entradas;
}
