import { describe, it, expect } from "vitest";
import { lerCsv, entradasDoLetterboxd, entradasDoGoodreads, lerGoodreads } from "./csv";
import { obraDeEntrada } from "../../lib/importar";

describe("lerCsv", () => {
  it("respeita aspas, vírgula, aspas dobradas e quebra de linha dentro do campo", () => {
    const r = lerCsv('Title,My Review\n"Duna, livro 1","Ótimo ""clássico""\nrecomendo"\n');
    expect(r).toEqual([{ Title: "Duna, livro 1", "My Review": 'Ótimo "clássico"\nrecomendo' }]);
  });

  it("ignora o BOM e as linhas em branco, e aceita CRLF", () => {
    const r = lerCsv("\uFEFFName,Year\r\nParasita,2019\r\n\r\n");
    expect(r).toEqual([{ Name: "Parasita", Year: "2019" }]);
  });
});

describe("Letterboxd", () => {
  const registros = lerCsv(
    "Date,Name,Year,Letterboxd URI,Rating\n2024-01-01,Parasita,2019,https://boxd.it/x,5\n2024-01-02,Duna,2021,https://boxd.it/y,\n"
  );

  it("o que foi visto entra Finalizado, como filme, com a nota em 0–10", () => {
    const [parasita, duna] = entradasDoLetterboxd(registros, "ratings.csv");
    expect(parasita).toMatchObject({
      titulo: "Parasita",
      tipo: "filme",
      statusExterno: "COMPLETED",
      nota: 10,
    });
    expect(duna.nota, "sem estrela, sem nota").toBeNull();
    expect(obraDeEntrada(parasita)).toMatchObject({
      status: "finalizado",
      tipo: "filme",
      rating: 10,
    });
  });

  it("a watchlist vai para a Fila", () => {
    const [e] = entradasDoLetterboxd(registros, "watchlist.csv");
    expect(obraDeEntrada(e).status).toBe("comecar");
  });

  it("um CSV que não é do Letterboxd é recusado com uma frase que diz o que fazer", () => {
    expect(() => entradasDoLetterboxd(lerCsv("Title,Author\nX,Y\n"))).toThrow(/Letterboxd/);
  });
});

describe("Goodreads", () => {
  const CSV =
    "Book Id,Title,Author,My Rating,Number of Pages,Exclusive Shelf,Private Notes\n" +
    "1,O Hobbit,Tolkien,4,310,read,reler em dezembro\n" +
    "2,Duna,Herbert,0,600,currently-reading,\n" +
    "3,Neuromancer,Gibson,0,271,to-read,\n";

  it("as três prateleiras viram Finalizado, Lendo e Fila", () => {
    const obras = entradasDoGoodreads(lerCsv(CSV)).map(obraDeEntrada);
    expect(obras.map((o) => o.status)).toEqual(["finalizado", "lendo", "comecar"]);
    expect(obras.every((o) => o.tipo === "livro")).toBe(true);
  });

  it("o lido chega na última página, com nota e a anotação privada em `notes`", () => {
    const [hobbit] = entradasDoGoodreads(lerCsv(CSV)).map(obraDeEntrada);
    expect(hobbit).toMatchObject({
      chapter: 310,
      last_chapter: 310,
      rating: 8,
      notes: "reler em dezembro",
    });
  });

  it("lê o arquivo de verdade", async () => {
    const arquivo = new File([CSV], "goodreads_library_export.csv", { type: "text/csv" });
    expect(await lerGoodreads(arquivo)).toHaveLength(3);
  });

  it("um CSV que não é do Goodreads é recusado", () => {
    expect(() => entradasDoGoodreads(lerCsv("Name,Year\nX,1\n"))).toThrow(/Goodreads/);
  });
});
