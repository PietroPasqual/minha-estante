// ---------- Importador: MyAnimeList ----------
// O MAL não tem API pública para ler a lista de alguém — a oficial exige
// OAuth2, que precisaria de um servidor guardando segredo e de uma tela
// de autorização. O que ele dá de graça é o EXPORT: Lista → Exportar, um
// arquivo que a pessoa baixa e traz para cá.
//
// Devolve ENTRADAS no formato do lib/importar.js, igual ao anilist.js.
// Nada aqui grava nem decide o que é duplicata.

import { ESTADO_ANILIST } from "../capitulosService";

// ---------- O arquivo vem comprimido ----------
// O MAL entrega `animelist_1234567890_-_5678901.xml.gz`. Quase ninguém
// descompacta antes de subir — e um `.gz` lido como texto vira lixo
// binário, que o DOMParser recusa com "arquivo inválido". A pessoa
// conferiria o arquivo certo dez vezes sem descobrir o motivo.
//
// `DecompressionStream` é do próprio navegador, sem biblioteca nenhuma.
// Onde não existir, a mensagem diz o que fazer em vez de mentir que o
// arquivo está corrompido.
const GZIP = [0x1f, 0x8b];

async function texto(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (!(buf[0] === GZIP[0] && buf[1] === GZIP[1])) return new TextDecoder().decode(buf);

  if (typeof DecompressionStream !== "function") {
    throw new Error("Descompacte o arquivo .gz antes de enviar — este navegador não faz isso.");
  }

  // O fluxo é montado à mão em vez de `new Blob([buf]).stream()`: o
  // `.stream()` do Blob não existe em toda parte, e o que falta na
  // biblioteca de teste costuma faltar também num navegador antigo.
  const fonte = new ReadableStream({
    start(c) {
      c.enqueue(buf);
      c.close();
    },
  });
  return new Response(fonte.pipeThrough(new DecompressionStream("gzip"))).text();
}

const texto1 = (no, ...nomes) => {
  for (const n of nomes) {
    const alvo = no.getElementsByTagName(n)[0];
    const v = alvo && alvo.textContent ? alvo.textContent.trim() : "";
    if (v) return v;
  }
  return "";
};

// O MAL não usa as palavras do AniList aqui: o export escreve
// "Finished Airing" para anime e "Finished" para mangá. O destino é o
// mesmo, então a tradução acontece antes de entregar a `ESTADO_ANILIST`.
// prettier-ignore
const PUBLICACAO = {
  "finished airing": "FINISHED",
  "finished":        "FINISHED",
  "currently airing":"RELEASING",
  "publishing":      "RELEASING",
  "on hiatus":       "HIATUS",
  "not yet aired":   "NOT_YET_RELEASED",
  "not yet published":"NOT_YET_RELEASED",
  "discontinued":    "CANCELLED",
};

const pubDe = (bruto) => ESTADO_ANILIST[PUBLICACAO[String(bruto || "").toLowerCase()]] || null;

function entradaDe(no, tipo) {
  const titulo = texto1(no, "series_title", "manga_title");
  if (!titulo) return null;

  const anime = tipo === "anime";
  return {
    fonte: "mal",
    idExterno: texto1(no, "series_animedb_id", "manga_mangadb_id") || null,
    titulo,
    // O export traz UM título só. A comparação com a estante vai ter de
    // se virar com ele — é a diferença real entre as duas fontes, e o
    // motivo de o AniList achar duplicata que o MAL não acha.
    titulos: [titulo],
    tipo: anime ? "anime" : "manga",
    statusExterno: texto1(no, "my_status"),
    // Volume lido não vira capítulo: "li 3 volumes" não diz quantos
    // capítulos são, e multiplicar por um número redondo seria inventar
    // progresso que a pessoa nunca declarou.
    progresso: Number(texto1(no, "my_watched_episodes", "my_read_chapters")) || 0,
    total: Number(texto1(no, "series_episodes", "manga_chapters")) || 0,
    nota: Number(texto1(no, "my_score")) || 0,
    pub: pubDe(texto1(no, "series_status", "manga_status")),
    // O export não tem capa. A obra entra sem, como qualquer obra
    // digitada à mão — e o botão de buscar capa continua ali.
    capa: null,
    notas: texto1(no, "my_comments"),
  };
}

export async function lerArquivo(file) {
  if (!file) throw new Error("Escolha o arquivo exportado do MyAnimeList.");

  const xml = await texto(file);
  const doc = new DOMParser().parseFromString(xml, "text/xml");

  // O DOMParser não estoura em XML quebrado: ele devolve um documento
  // com <parsererror> dentro. Sem conferir isto, um arquivo inválido
  // seguiria adiante e viraria "lista sem obras", que é a mensagem
  // errada para o problema.
  if (doc.getElementsByTagName("parsererror").length) {
    throw new Error("Esse arquivo não é o export do MyAnimeList (XML inválido).");
  }

  const animes = [...doc.getElementsByTagName("anime")];
  const mangas = [...doc.getElementsByTagName("manga")];
  if (!animes.length && !mangas.length) {
    // Acontece com quem sobe o export do PERFIL em vez do da lista, ou o
    // arquivo errado da pasta de downloads.
    throw new Error("Não achei obras nesse arquivo. Ele é o export da sua lista do MyAnimeList?");
  }

  const entradas = [
    ...animes.map((n) => entradaDe(n, "anime")),
    ...mangas.map((n) => entradaDe(n, "manga")),
  ].filter(Boolean);

  if (!entradas.length) throw new Error("As obras desse arquivo estão sem título.");
  return entradas;
}
