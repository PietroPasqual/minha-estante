import { estaArquivada } from "../../lib/arquivo";

// ---------- Estatísticas do perfil ----------
// Agrupa as obras da estante por "tipos" (ex.: anime-like vs mangá-like)
// e resume em contagens por status, nota média e capítulos/episódios lidos.
// Tudo calculado a partir de `obras`, sem chamar o banco de novo.

export function agruparStats(obras, tipos) {
  const grupo = obras.filter((o) => tipos.includes(o.tipo || "manga"));
  const ativas = grupo.filter((o) => !estaArquivada(o));
  const arquivadas = grupo.length - ativas.length;

  const porStatus = { lendo: 0, comecar: 0, finalizado: 0 };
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

  return {
    total: grupo.length,
    notaMedia: qtdNota ? somaNota / qtdNota : 0,
    favoritos,
    arquivadas,
    porStatus,
  };
}
