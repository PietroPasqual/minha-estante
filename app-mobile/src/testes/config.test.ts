import { VARIAVEIS_EXIGIDAS, lerConfig } from "@/dados/config";

const COMPLETO = {
  EXPO_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  EXPO_PUBLIC_SUPABASE_ANON_KEY: "chave-anonima-de-mentira",
};

describe("lerConfig", () => {
  it("aceita o conjunto completo", () => {
    const config = lerConfig(COMPLETO);
    expect(config.ok).toBe(true);
    if (config.ok) {
      expect(config.url).toBe(COMPLETO.EXPO_PUBLIC_SUPABASE_URL);
      expect(config.chaveAnonima).toBe(COMPLETO.EXPO_PUBLIC_SUPABASE_ANON_KEY);
    }
  });

  it("nomeia cada variável que falta, e não só a primeira", () => {
    const config = lerConfig({});
    expect(config.ok).toBe(false);
    if (!config.ok) expect(config.faltando).toEqual([...VARIAVEIS_EXIGIDAS]);
  });

  it("trata espaço em branco como ausência", () => {
    const config = lerConfig({ ...COMPLETO, EXPO_PUBLIC_SUPABASE_ANON_KEY: "   " });
    expect(config.ok).toBe(false);
    if (!config.ok) expect(config.faltando).toContain("EXPO_PUBLIC_SUPABASE_ANON_KEY");
  });

  it("recusa URL sem https, que mandaria a chave por texto puro", () => {
    const config = lerConfig({ ...COMPLETO, EXPO_PUBLIC_SUPABASE_URL: "http://x.supabase.co" });
    expect(config.ok).toBe(false);
    if (!config.ok) expect(config.invalidas).toContain("EXPO_PUBLIC_SUPABASE_URL");
  });

  it("recusa URL que não é URL", () => {
    const config = lerConfig({ ...COMPLETO, EXPO_PUBLIC_SUPABASE_URL: "abcdefghijklmnopqrst" });
    expect(config.ok).toBe(false);
    if (!config.ok) expect(config.invalidas).toContain("EXPO_PUBLIC_SUPABASE_URL");
  });

  it("separa faltando de inválida — são conselhos diferentes na tela", () => {
    const config = lerConfig({ EXPO_PUBLIC_SUPABASE_URL: "nao-e-url" });
    expect(config.ok).toBe(false);
    if (!config.ok) {
      expect(config.faltando).toEqual(["EXPO_PUBLIC_SUPABASE_ANON_KEY"]);
      expect(config.invalidas).toEqual(["EXPO_PUBLIC_SUPABASE_URL"]);
    }
  });
});
