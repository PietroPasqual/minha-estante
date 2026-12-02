import manga from "./capas/manga.svg";
import serie from "./capas/serie.svg";

const CAPAS_EXEMPLO = { manga, serie };

export const comCapaDeExemplo = (obra) => ({ ...obra, cover_url: CAPAS_EXEMPLO[obra.tipo] });
