// ---------- a imagem que sobe para o Storage ----------
// As regras de `app-react/src/services/avatarService.js` e `capaService.js`:
// lista fechada de tipos (SVG é documento com script dentro) e 5 MB, que é o
// teto dos baldes (supabase/storage-completo.sql).
export const TAMANHO_MAXIMO = 5 * 1024 * 1024;
export const TIPOS_DE_PERFIL = ["image/jpeg", "image/png", "image/webp"];
// `capas` aceita mais formatos no balde; o app oferece os que qualquer tela desenha.
export const TIPOS_DE_CAPA = [...TIPOS_DE_PERFIL, "image/gif"];

export type ImagemEscolhida = { uri: string; tipo: string; tamanho: number | null };

export function problemaNaImagem(
  tipo: string,
  tamanho: number | null | undefined,
  tipos: string[] = TIPOS_DE_PERFIL
): string | null {
  if (!tipos.includes(tipo.toLowerCase())) {
    return tipos.includes("image/gif")
      ? "Use uma imagem JPG, PNG, WebP ou GIF."
      : "Use uma imagem JPG, PNG ou WebP.";
  }
  if (typeof tamanho === "number" && tamanho > TAMANHO_MAXIMO) {
    return "Imagem muito grande (máx. 5 MB).";
  }
  return null;
}

const EXTENSAO: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// `<user_id>/<agora>-<sorteio>.<ext>`: a pasta do dono, que é o que as
// políticas do balde exigem.
export function caminhoDoEnvio(
  userId: string,
  tipo: string,
  agora: number = Date.now(),
  sorteio: string = Math.random().toString(36).slice(2, 8)
): string {
  return `${userId}/${agora}-${sorteio}.${EXTENSAO[tipo.toLowerCase()] ?? "jpg"}`;
}
