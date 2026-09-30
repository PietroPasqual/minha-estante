import { TIPOS } from "./helpers";

// ---------- Mapa de volumes ----------
// Diz quais capítulos formam cada volume encadernado:
//
//     [{ v: 1, de: 1, ate: 4 }, { v: 2, de: 5, ate: 10 }]
//
// Precisa ser um mapa, e não uma divisão, porque volume não tem tamanho
// fixo: o primeiro pode trazer 4 capítulos e o segundo, 6. Dividir o
// total pela quantidade de volumes acerta na média e erra em todos.
//
// Vale para mangá e livro. Manhwa quase nunca tem volume — é publicado
// por episódio e não é encadernado — então o campo fica vazio, e vazio
// aqui significa "esta obra não tem volumes", não "faltou preencher".

// Texto compacto, do jeito que se lê na lombada: "1:1-4, 2:5-10, 3:11-18".
// Também aceita volume de um capítulo só ("4:19") e ponto e vírgula ou
// quebra de linha no lugar da vírgula.
const LINHA = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*$/;

export function deTexto(txt) {
  if (!txt || typeof txt !== "string") return [];
  return txt
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = LINHA.exec(p);
      if (!m) return null;
      const de = parseFloat(m[2]);
      // "4:19" é um volume com um capítulo só: o fim é o próprio começo
      const ate = m[3] === undefined ? de : parseFloat(m[3]);
      return { v: parseFloat(m[1]), de, ate };
    })
    .filter(Boolean);
}

export const paraTexto = (mapa) =>
  (mapa || [])
    .map(({ v, de, ate }) => (de === ate ? `${v}:${de}` : `${v}:${de}-${ate}`))
    .join(", ");

// Ordena por capítulo inicial e joga fora o que não faz sentido. Não
// conserta sobreposição: isso é decisão de quem digitou, e o formulário
// avisa em vez de adivinhar.
export function normalizar(mapa) {
  return (mapa || [])
    .filter((f) => f && isFinite(f.v) && isFinite(f.de) && isFinite(f.ate) && f.ate >= f.de)
    .sort((a, b) => a.de - b.de || a.v - b.v);
}

// Em que volume está o capítulo. null quando não há mapa, quando o
// capítulo é anterior ao primeiro volume, ou quando cai num buraco.
export function volumeDe(mapa, capitulo) {
  const cap = Number(capitulo);
  if (!isFinite(cap)) return null;
  const faixa = normalizar(mapa).find((f) => cap >= f.de && cap <= f.ate);
  return faixa ? faixa.v : null;
}

// A faixa de um volume, para o botão "marquei o volume 6".
export function faixaDe(mapa, volume) {
  const v = Number(volume);
  return normalizar(mapa).find((f) => f.v === v) || null;
}

export const totalDeVolumes = (mapa) => normalizar(mapa).length;

// O último capítulo coberto pelo mapa — serve para dizer "o mapa vai até
// o capítulo 18" e comparar com o total conhecido da obra.
export function ultimoCapitulo(mapa) {
  const n = normalizar(mapa);
  return n.length ? Math.max(...n.map((f) => f.ate)) : null;
}

// Problemas que valem um aviso na tela. Devolve frases prontas, na ordem
// em que incomodam. Buraco entre volumes NÃO entra: é comum ter só parte
// da coleção mapeada, e reclamar disso seria implicar com uso legítimo.
export function problemas(mapa) {
  const lista = normalizar(mapa);
  const avisos = [];

  const repetidos = new Set();
  const vistos = new Set();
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
    const ant = lista[i - 1];
    const at = lista[i];
    if (at.de <= ant.ate) {
      avisos.push(`Volumes ${ant.v} e ${at.v} se sobrepõem no capítulo ${at.de}.`);
      break; // um aviso basta; a pessoa conserta e vê o próximo
    }
  }

  return avisos;
}

// ---------- Como chamar a faixa, por tipo de obra ----------
// A estrutura é a mesma: "temporada 2 vai do episódio 13 ao 24" tem a
// mesma forma que "volume 2 vai do capítulo 5 ao 10". Só o nome muda.
//
// Isto NÃO substitui a coluna `temporada`: aquela diz "esta entrada É a
// 2ª temporada", para quem cadastra uma entrada por temporada. O mapa é
// para quem cadastra a série inteira numa entrada só, com episódios
// numerados direto. Os dois jeitos convivem.
export const ROTULOS = {
  temporada: {
    um: "Temporada",
    oUm: "a temporada",
    plural: "Temporadas",
    formato: "temporada:primeiro-último",
    exemplo: "1:1-12, 2:13-24",
    selo: (n) => `T${n}`,
  },
  volume: {
    um: "Volume",
    oUm: "o volume",
    plural: "Volumes",
    formato: "volume:primeiro-último",
    exemplo: "1:1-4, 2:5-10, 3:11-18",
    selo: (n) => `vol. ${n}`,
  },
};

export const rotuloDe = (tipo) =>
  (TIPOS[tipo] || TIPOS.manga).temporadas ? ROTULOS.temporada : ROTULOS.volume;

// ---------- de que ASSUNTO o mapa é, em cada tipo ----------
// `rotuloDe` responde "como chamar a faixa" e cai em volume em tudo que
// não tem temporada — inclusive no filme, que não tem nem um nem outro.
// Isso basta para escrever um rótulo e NÃO basta para decidir se um mapa
// já preenchido continua valendo quando a pessoa troca o tipo.
//
// É outra pergunta, e ela tem três respostas. "1:1-12, 2:13-24" digitado
// como TEMPORADA de uma série passa a ser um mapa de volumes se o tipo
// virar mangá: mesmo texto, outro significado, e o app conta volume onde
// havia temporada. Já mangá -> livro é a mesma família, e o mapa continua
// querendo dizer o que queria. Filme é família NENHUMA: conta-se em
// minutos, e não em partes — o mapa não sobrevive à troca para ele nem
// dele para outro.
export const familiaDoMapa = (tipo) => {
  const t = TIPOS[tipo] || TIPOS.manga;
  if (t.minutos) return null;
  return t.temporadas ? "temporada" : "volume";
};

// ---------- Ler o mapa pronto do MangaDex ----------
// A rota /manga/{id}/aggregate devolve os volumes com os capítulos de
// cada um. Formato confirmado numa consulta real:
//
//   { volumes: { "1": { volume: "1", count: 6,
//                       chapters: { "6": {...}, "5": {...}, ... } } } }
//
// Três armadilhas que só aparecem olhando a resposta de verdade:
//
//  - os capítulos vêm em ordem DECRESCENTE, então é mínimo e máximo, não
//    primeiro e último;
//  - a chave "none" existe, nos dois níveis, para o que não tem volume
//    ou número — e viraria NaN se entrasse na conta;
//  - quando não há nada que case com o filtro, a API devolve `[]` em vez
//    de `{}` (herança do PHP), então checar "é objeto" não basta.
export function mapaDoAggregate(agg) {
  const volumes = agg && agg.volumes;
  if (!volumes || typeof volumes !== "object" || Array.isArray(volumes)) return [];

  const faixas = [];

  for (const [chaveVol, dados] of Object.entries(volumes)) {
    const v = parseFloat(chaveVol);
    if (!isFinite(v)) continue; // "none"

    const caps = (dados && dados.chapters) || {};
    const numeros = Object.keys(caps)
      .map(parseFloat)
      .filter((n) => isFinite(n)); // "none" de novo
    if (!numeros.length) continue;

    faixas.push({ v, de: Math.min(...numeros), ate: Math.max(...numeros) });
  }

  return normalizar(faixas);
}
