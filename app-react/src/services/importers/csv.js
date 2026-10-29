// ---------- Importadores por arquivo CSV: Letterboxd e Goodreads ----------
// O Trakt saiu da lista quando passou a exigir assinatura VIP para criar
// chave de API (ver ImportarModal.jsx), e quem tinha filme ou livro em
// outro lugar ficou sem porta automática. O Letterboxd e o Goodreads
// exportam CSV padronizado, e ler CSV é trabalho do navegador: nenhuma
// Edge Function, nenhuma chave, nenhuma cota.
//
// Devolve ENTRADAS no formato do lib/importar.js, igual ao anilist.js e
// ao mal.js. Nada aqui grava nem decide o que é duplicata.

// ---------- o CSV, lido à mão ----------
// RFC 4180 de verdade: campo entre aspas pode ter vírgula, aspas
// dobradas e quebra de linha — e as resenhas do Goodreads têm as três.
// Um `split(",")` quebraria a primeira resenha com vírgula.
export function lerCsv(texto) {
  const linhas = [];
  let linha = [];
  let campo = "";
  let entreAspas = false;
  const s = String(texto || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (entreAspas) {
      if (c === '"' && s[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') entreAspas = false;
      else campo += c;
    } else if (c === '"') entreAspas = true;
    else if (c === ",") {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (campo || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  const [cabecalho = [], ...corpo] = linhas.filter((l) => l.some((v) => v.trim()));
  const nomes = cabecalho.map((n) => n.trim());
  return corpo.map((l) => Object.fromEntries(nomes.map((n, i) => [n, (l[i] || "").trim()])));
}

const exigir = (registros, colunas, site) => {
  const tem = registros.length && colunas.every((c) => c in registros[0]);
  if (!tem)
    throw new Error(
      `Esse arquivo não parece um export do ${site}. Confira se escolheu o .csv certo.`
    );
};

// ---------- Letterboxd ----------
// Settings → Data → Export Your Data entrega um .zip com vários CSV. Os
// que servem: `watched.csv` (o que a pessoa viu), `ratings.csv` e
// `diary.csv` (com a nota, de 0,5 a 5 estrelas) e `watchlist.csv` (o
// que quer ver). Os quatro têm `Name` e `Year`; só o nome do arquivo diz
// se é watchlist, e é por ele que a Fila é decidida.
//
// O Letterboxd não exporta duração: o filme entra Finalizado sem total,
// e o botão de buscar capítulos e capa do formulário completa depois.
export function entradasDoLetterboxd(registros, nomeDoArquivo = "") {
  exigir(registros, ["Name", "Year"], "Letterboxd");
  const querVer = /watchlist/i.test(nomeDoArquivo);
  return registros
    .filter((r) => r.Name)
    .map((r) => {
      const estrelas = Number(r.Rating);
      return {
        titulo: r.Name,
        tipo: "filme",
        statusExterno: querVer ? "PLANNING" : "COMPLETED",
        progresso: 0,
        total: 0,
        // 5 estrelas viram 10: a régua da estante é de 0 a 10.
        nota: Number.isFinite(estrelas) && estrelas > 0 ? estrelas * 2 : null,
      };
    });
}

// ---------- Goodreads ----------
// My Books → Import and export → Export Library. Um CSV só, com a
// prateleira exclusiva de cada livro em `Exclusive Shelf`: `read`,
// `currently-reading` ou `to-read` (e prateleiras próprias, que caem na
// Fila — o destino neutro do lib/importar.js).
const PRATELEIRA = {
  read: "COMPLETED",
  "currently-reading": "CURRENT",
  "to-read": "PLANNING",
};

export function entradasDoGoodreads(registros) {
  exigir(registros, ["Title", "Exclusive Shelf"], "Goodreads");
  return registros
    .filter((r) => r.Title)
    .map((r) => {
      const status = PRATELEIRA[r["Exclusive Shelf"]] || "PLANNING";
      const paginas = Number(r["Number of Pages"]) || 0;
      const estrelas = Number(r["My Rating"]);
      return {
        titulo: r.Title,
        tipo: "livro",
        statusExterno: status,
        // Lido inteiro vai até a última página; o lib/importar.js já leva
        // o progresso ao total quando o status é Finalizado.
        progresso: 0,
        total: paginas,
        nota: Number.isFinite(estrelas) && estrelas > 0 ? estrelas * 2 : null,
        // A anotação privada do Goodreads vai para `notes`, que também é
        // privada aqui. A resenha pública não vem: ela é texto para os
        // outros, e decidir publicá-la no Estanty é da pessoa.
        notas: r["Private Notes"] || "",
      };
    });
}

const textoDe = (arquivo) => {
  if (!arquivo) return Promise.reject(new Error("Escolha o arquivo exportado."));
  return arquivo.text();
};

export async function lerLetterboxd(arquivo) {
  return entradasDoLetterboxd(lerCsv(await textoDe(arquivo)), arquivo.name);
}

export async function lerGoodreads(arquivo) {
  return entradasDoGoodreads(lerCsv(await textoDe(arquivo)));
}
