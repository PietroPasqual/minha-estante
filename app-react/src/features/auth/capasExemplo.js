import manga from "./capas/manga.svg?no-inline";
import serie from "./capas/serie.svg?no-inline";

const CAPAS_EXEMPLO = { manga, serie };

export const comCapaDeExemplo = (obra) => ({ ...obra, cover_url: CAPAS_EXEMPLO[obra.tipo] });
