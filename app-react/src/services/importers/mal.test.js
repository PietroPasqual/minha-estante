import { describe, it, expect } from "vitest";
import { gzipSync } from "node:zlib";
import { lerArquivo } from "./mal";

// O arquivo do MAL só é lido por `arrayBuffer()`. Um objeto com esse
// método é um arquivo o bastante — e evita depender do `File` da
// biblioteca de teste, que não é o do navegador.
const arquivo = (conteudo) => ({
  arrayBuffer: async () =>
    typeof conteudo === "string" ? new TextEncoder().encode(conteudo).buffer : conteudo,
});

// O formato real do export, com CDATA e tudo. Anime e mangá usam nomes
// de campo DIFERENTES para as mesmas coisas — é a parte que mais erra
// quem escreve o parser de memória.
const XML_ANIME = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist>
  <myinfo>
    <user_name><![CDATA[fulano]]></user_name>
    <user_export_type>1</user_export_type>
  </myinfo>
  <anime>
    <series_animedb_id>1</series_animedb_id>
    <series_title><![CDATA[Cowboy Bebop]]></series_title>
    <series_type>TV</series_type>
    <series_episodes>26</series_episodes>
    <series_status>Finished Airing</series_status>
    <my_watched_episodes>26</my_watched_episodes>
    <my_score>9</my_score>
    <my_status>Completed</my_status>
    <my_comments><![CDATA[o melhor final]]></my_comments>
  </anime>
  <anime>
    <series_animedb_id>21</series_animedb_id>
    <series_title><![CDATA[One Piece]]></series_title>
    <series_episodes>0</series_episodes>
    <series_status>Currently Airing</series_status>
    <my_watched_episodes>1090</my_watched_episodes>
    <my_score>0</my_score>
    <my_status>Watching</my_status>
    <my_comments><![CDATA[]]></my_comments>
  </anime>
</myanimelist>`;

const XML_MANGA = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist>
  <myinfo><user_export_type>2</user_export_type></myinfo>
  <manga>
    <manga_mangadb_id>2</manga_mangadb_id>
    <manga_title><![CDATA[Berserk]]></manga_title>
    <manga_volumes>41</manga_volumes>
    <manga_chapters>374</manga_chapters>
    <manga_status>Publishing</manga_status>
    <my_read_volumes>10</my_read_volumes>
    <my_read_chapters>100</my_read_chapters>
    <my_score>10</my_score>
    <my_status>On-Hold</my_status>
  </manga>
</myanimelist>`;

describe("o export de anime", () => {
  it("lê título, total, progresso e nota", async () => {
    const [bebop] = await lerArquivo(arquivo(XML_ANIME));
    expect(bebop).toMatchObject({
      fonte: "mal",
      idExterno: "1",
      titulo: "Cowboy Bebop",
      tipo: "anime",
      statusExterno: "Completed",
      progresso: 26,
      total: 26,
      nota: 9,
      notas: "o melhor final",
    });
  });

  it("a situação da publicação vem traduzida", async () => {
    const [bebop, onePiece] = await lerArquivo(arquivo(XML_ANIME));
    expect(bebop.pub).toBe("finalizada");
    expect(onePiece.pub).toBe("lancamento");
  });

  // Série no ar sai com `series_episodes` em 0 no export. Zero não é
  // "nenhum episódio": é "o MAL não fecha a conta enquanto está saindo".
  it("total 0 fica 0, e o progresso continua o que a pessoa marcou", async () => {
    const [, onePiece] = await lerArquivo(arquivo(XML_ANIME));
    expect(onePiece.total).toBe(0);
    expect(onePiece.progresso).toBe(1090);
  });

  it("nota 0 é ausência de nota, e chega como 0", async () => {
    const [, onePiece] = await lerArquivo(arquivo(XML_ANIME));
    expect(onePiece.nota).toBe(0);
  });

  it("o export não tem capa, e isso não é erro", async () => {
    const [bebop] = await lerArquivo(arquivo(XML_ANIME));
    expect(bebop.capa).toBe(null);
  });
});

describe("o export de mangá, que usa outros nomes de campo", () => {
  it("lê `manga_title` e `my_read_chapters`", async () => {
    const [berserk] = await lerArquivo(arquivo(XML_MANGA));
    expect(berserk).toMatchObject({
      idExterno: "2",
      titulo: "Berserk",
      tipo: "manga",
      statusExterno: "On-Hold",
      progresso: 100,
      total: 374,
      nota: 10,
      pub: "lancamento",
    });
  });

  // "Li 3 volumes" não diz quantos capítulos são. Multiplicar por um
  // número redondo seria inventar progresso que ninguém declarou.
  it("volume lido NÃO vira capítulo", async () => {
    const [berserk] = await lerArquivo(arquivo(XML_MANGA));
    expect(berserk.progresso).toBe(100); // e não 10 volumes virando nada
  });

  it("campo ausente não quebra a entrada", async () => {
    const [berserk] = await lerArquivo(arquivo(XML_MANGA));
    expect(berserk.notas).toBe("");
  });
});

describe("um arquivo com os dois", () => {
  it("anime e mangá saem na mesma lista, cada um com seu tipo", async () => {
    const xml = XML_ANIME.replace(
      "</myanimelist>",
      `<manga><manga_title><![CDATA[Berserk]]></manga_title><my_status>Reading</my_status></manga></myanimelist>`
    );
    const r = await lerArquivo(arquivo(xml));
    expect(r).toHaveLength(3);
    expect(r.filter((e) => e.tipo === "anime")).toHaveLength(2);
    expect(r.filter((e) => e.tipo === "manga")).toHaveLength(1);
  });
});

// O MAL entrega `.xml.gz`. Quase ninguém descompacta antes de subir, e um
// gz lido como texto viraria "arquivo inválido" — a pessoa conferiria o
// arquivo certo dez vezes sem descobrir o motivo.
describe("o arquivo comprimido, que é como o MAL entrega", () => {
  it("lê o .gz direto", async () => {
    const gz = gzipSync(Buffer.from(XML_ANIME, "utf8"));
    const r = await lerArquivo(arquivo(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.length)));
    expect(r).toHaveLength(2);
    expect(r[0].titulo).toBe("Cowboy Bebop");
  });

  it("o .xml solto continua funcionando", async () => {
    expect(await lerArquivo(arquivo(XML_ANIME))).toHaveLength(2);
  });
});

describe("os erros dizem o que fazer", () => {
  it("sem arquivo", async () => {
    await expect(lerArquivo(null)).rejects.toThrow(/Escolha o arquivo/);
  });

  // O DOMParser não estoura em XML quebrado: devolve um documento com
  // <parsererror> dentro. Sem conferir isso, o arquivo inválido viraria
  // "lista sem obras", que é a mensagem errada para o problema.
  it("XML quebrado é reconhecido como XML quebrado", async () => {
    await expect(lerArquivo(arquivo("<myanimelist><anime>"))).rejects.toThrow(/XML inválido/);
  });

  it("arquivo que não é do MAL", async () => {
    await expect(lerArquivo(arquivo("<outra-coisa><x/></outra-coisa>"))).rejects.toThrow(
      /export da sua lista/
    );
  });

  it("obras sem título nenhum", async () => {
    const xml = "<myanimelist><anime><my_status>Completed</my_status></anime></myanimelist>";
    await expect(lerArquivo(arquivo(xml))).rejects.toThrow(/sem título/);
  });
});
