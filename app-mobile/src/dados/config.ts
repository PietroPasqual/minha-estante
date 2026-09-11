export const VARIAVEIS_EXIGIDAS = [
  "EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY",
] as const;

export type NomeDeVariavel = (typeof VARIAVEIS_EXIGIDAS)[number];

export type Config =
  | { ok: true; url: string; chaveAnonima: string }
  | { ok: false; faltando: NomeDeVariavel[]; invalidas: NomeDeVariavel[] };

const limpar = (valor: string | undefined): string =>
  typeof valor === "string" ? valor.trim() : "";

const ehUrlDeProjeto = (valor: string): boolean => {
  if (!valor.startsWith("https://")) return false;
  try {
    const { protocol, hostname } = new URL(valor);
    return protocol === "https:" && hostname.length > 0;
  } catch {
    return false;
  }
};

export function lerConfig(ambiente: Record<string, string | undefined>): Config {
  const faltando: NomeDeVariavel[] = [];
  const invalidas: NomeDeVariavel[] = [];

  for (const nome of VARIAVEIS_EXIGIDAS) {
    if (!limpar(ambiente[nome])) faltando.push(nome);
  }

  const url = limpar(ambiente.EXPO_PUBLIC_SUPABASE_URL);
  const chaveAnonima = limpar(ambiente.EXPO_PUBLIC_SUPABASE_ANON_KEY);

  if (url && !ehUrlDeProjeto(url)) invalidas.push("EXPO_PUBLIC_SUPABASE_URL");

  if (faltando.length > 0 || invalidas.length > 0) return { ok: false, faltando, invalidas };
  return { ok: true, url, chaveAnonima };
}

export const config: Config = lerConfig({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});
