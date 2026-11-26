// ---------- uma sugestão, venha de onde vier ----------
// TMDB, Open Library e AniList descrevem a mesma coisa de jeitos
// incompatíveis. Quem consome a lista não sabe de onde ela veio — é o
// mesmo formato que o `sugestoesVia*` da web devolve.
export type Sugestao = {
  id: string;
  titulo: string;
  total: number;
  aprox?: boolean;
  pub: EstadoDePublicacao;
  capa: string | null;
  ano: number | null;
  sinopse: string;
  generos: string[];
  altTitles: string[];
  adulto: boolean;
  ids: Record<string, string>;
};

// Os três que a coluna `pub_status` aceita (obras_pub_status_check).
export type EstadoDePublicacao = "lancamento" | "finalizada" | "pausada";

export type Faixa = { v: number; de: number; ate: number };

export type Detalhe = Omit<Sugestao, "id" | "altTitles"> & { temporadas: Faixa[] };
