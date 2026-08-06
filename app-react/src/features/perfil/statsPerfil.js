import { estaArquivada } from "../../lib/arquivo";
import { STATUS } from "../../lib/helpers";
import { totaisDeReleitura, maisRelidas } from "../../lib/releitura";

// ---------- Estatísticas do perfil ----------
// Agrupa as obras da estante por "tipos" (ex.: anime-like vs mangá-like)
// e resume em contagens por status, nota média e capítulos/episódios lidos.
// Tudo calculado a partir de `obras`, sem chamar o banco de novo.

export function agruparStats(obras, tipos) {
  const grupo = obras.filter((o) => tipos.includes(o.tipo || "manga"));
  const ativas = grupo.filter((o) => !estaArquivada(o));
  const arquivadas = grupo.length - ativas.length;

  // Sai de STATUS, e não de uma lista escrita à mão aqui. Com o objeto
  // literal, um status novo não aparecia neste cartão — e não aparecia
  // em SILÊNCIO: o `!== undefined` abaixo simplesmente não contava a
  // obra, e o total do cartão passava a não bater com a estante.
  const porStatus = Object.fromEntries(Object.keys(STATUS).map((k) => [k, 0]));
  let favoritos = 0;
  let somaNota = 0;
  let qtdNota = 0;

  ativas.forEach((o) => {
    if (porStatus[o.status] !== undefined) porStatus[o.status] += 1;
    if (o.favorite) favoritos += 1;
    if (o.rating !== null && o.rating !== undefined) {
      somaNota += Number(o.rating);
      qtdNota += 1;
    }
  });

  // Releitura conta do grupo INTEIRO, arquivada incluída: ter lido três
  // vezes é um fato do passado, e arquivar não o desfaz.
  const releituras = totaisDeReleitura(grupo);

  return {
    total: grupo.length,
    notaMedia: qtdNota ? somaNota / qtdNota : 0,
    favoritos,
    arquivadas,
    porStatus,
    releituras,
    campeas: maisRelidas(grupo, 3),
  };
}
