// ---------- a cor em tom suave (o "soft" do Steely) ----------
// O Steely pinta o fundo de um selo, de um aviso ou do quadro de um ícone
// com a própria cor de destaque a 7–16%, e escreve por cima com a cor
// cheia. A conta é esta: o token, com transparência — e o par que a tela
// desenha é medido no teste de contraste, já misturado ao fundo.
export function tom(cor: string, alfa: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(cor);
  if (!m) return cor;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`;
}
