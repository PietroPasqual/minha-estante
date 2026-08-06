// ---------- Leitura do catálogo da MangaUpdates ----------
// Ela não hospeda capítulo nenhum: é um catálogo, e o trabalho dele é
// saber em que ponto cada obra está. Por isso costuma acertar onde o
// MangaDex erra — lá só existe o que alguém subiu, e manhwa coreano
// quase sempre está incompleto.
//
// O detalhe da série devolve dois campos com a resposta, e eles
// discordam. Exemplo real (The Knight Only Lives Today):
//
//   latest_chapter : 108
//   completed      : false
//   status         : "112 Chapters + Prologue (On Hiatus)
//
//                     S1: 112 Chapters (1 ~112)
//                     S2: TBA"
//
// O certo é 112, e quem sabe disso é o texto do `status`, não o campo
// numérico. Daí este arquivo: o texto é escrito por gente, em formato
// livre, então a leitura dele merece estar separada e testada.

// "112 Chapters", "45 chapter", "1 Chapter" — e NÃO "12 Volumes", que é
// outra contagem e daria um número muito menor.
const CAPITULOS = /(\d+(?:\.\d+)?)\s*chapters?\b/gi;

// Pega o MAIOR número de capítulos citado no texto. Obras em temporadas
// listam várias linhas ("S1: 112 Chapters", "S2: TBA"); o maior é o que
// mais se aproxima de "até onde já saiu".
export function totalDoStatus(texto) {
  if (!texto || typeof texto !== "string") return 0;
  let maior = 0;
  for (const [, n] of texto.matchAll(CAPITULOS)) {
    const v = parseFloat(n);
    if (!isNaN(v) && v > maior) maior = v;
  }
  return maior;
}

// A situação vem entre parênteses no fim da primeira linha. Os valores
// que a MangaUpdates usa são poucos e estáveis; o `completed` booleano
// entra como reforço quando o texto não diz nada.
export function estadoDoStatus(texto, completed) {
  const t = String(texto || "").toLowerCase();
  if (t.includes("hiatus")) return "pausada";
  if (t.includes("cancel")) return "pausada";
  if (t.includes("complete")) return "finalizada";
  if (t.includes("ongoing")) return "lancamento";
  return completed ? "finalizada" : "lancamento";
}

// O que NÃO é história em quadrinhos. A MangaUpdates cataloga a NOVELA e
// a adaptação como entradas separadas, com títulos quase iguais — e a
// novela costuma vir primeiro na relevância. Foi assim que um manhwa no
// capítulo 270 apareceu no app com 890, que é escala de web novel.
//
// A função de borda já escolhe pelo tipo, mas a recusa é repetida aqui:
// se uma versão antiga dela continuar publicada, o app ainda se protege
// sozinho, sem depender de republicação.
const NAO_E_QUADRINHO = ["novel", "artbook", "doujinshi", "drama cd"];

// Tipo AUSENTE também é recusa, e isso é deliberado. O detalhe da
// MangaUpdates sempre traz `type` — se ele não chegou, quem respondeu foi
// uma versão antiga da função de borda, a mesma que não sabe filtrar
// novela. Aceitar nesse caso é aceitar justamente o que se quer evitar:
// foi assim que um manhwa no capítulo 270 recebeu os 890 da web novel.
//
// Recusando, o app cai para MangaDex e AniList enquanto a função não for
// republicada. Erra para menos, que é o erro reversível.
export const ehQuadrinho = (tipo) => {
  const t = String(tipo || "")
    .toLowerCase()
    .trim();
  return t !== "" && !NAO_E_QUADRINHO.includes(t);
};

// O total final é o maior entre o que o texto diz e o campo numérico:
// um cobre o outro quando o texto não traz contagem ("Ongoing" sozinho)
// ou quando o campo está atrasado, como no exemplo acima.
export function lerSerie(detalhe) {
  if (!detalhe) return null;
  if (!ehQuadrinho(detalhe.type)) return null;
  const doTexto = totalDoStatus(detalhe.status);
  const doCampo = Number(detalhe.latest_chapter) || 0;
  return {
    titulo: detalhe.title || "",
    total: Math.max(doTexto, doCampo),
    // sempre aproximado: é o quanto o catálogo sabe, não uma garantia
    // de que o próximo não sai amanhã
    aprox: !detalhe.completed,
    pub: estadoDoStatus(detalhe.status, detalhe.completed),
  };
}
