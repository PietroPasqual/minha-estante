import { SITE } from "@/nucleo/compartilhar";

// ---------- o "Sobre" (Passo 12k, ADR 0047) ----------
// O que o aceite da loja pede que o revisor ache (Passo 5): os Termos, a
// Política de privacidade e o suporte. As três páginas moram no site
// (`app-react/public/`), e o texto delas é do dono — hoje ainda com
// marcadores PREENCHER.
export type Documento = {
  chave: "termos" | "privacidade" | "suporte";
  titulo: string;
  url: string;
};

export const DOCUMENTOS: readonly Documento[] = [
  { chave: "termos", titulo: "Termos de uso", url: `${SITE}/termos.html` },
  { chave: "privacidade", titulo: "Política de privacidade", url: `${SITE}/privacidade.html` },
  { chave: "suporte", titulo: "Suporte", url: `${SITE}/suporte.html` },
];

export const urlDe = (chave: Documento["chave"]): string =>
  (DOCUMENTOS.find((d) => d.chave === chave) as Documento).url;

// ---------- de onde vêm os dados do catálogo ----------
// Capas, títulos, sinopses e capítulos vêm destes serviços (os endereços
// estão em `src/recursos/catalogo` e `src/recursos/novidades`). Os termos
// da API do TMDB pedem o aviso abaixo, com estas palavras, na tela de
// créditos ou "sobre" do aplicativo.
export const FONTES_DO_CATALOGO = [
  "AniList",
  "MangaDex",
  "MangaUpdates",
  "TMDB",
  "Open Library",
] as const;

export const AVISO_DO_TMDB =
  "Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.";

// A versão que a loja mostra (`app.json` → `expo.version`). Sem ela (um
// build sem configuração), a tela diz que não sabe, em vez de inventar.
export function versaoDoApp(config: { version?: unknown } | null | undefined): string {
  const v = config?.version;
  return typeof v === "string" && v.trim() ? v.trim() : "desconhecida";
}
