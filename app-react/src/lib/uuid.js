// ---------- Um UUID v4, com rede de proteção ----------
// Usado para girar o token do link da estante pública. Precisa ser
// IMPREVISÍVEL: quem adivinhar o valor abre a estante de alguém sem
// pedir licença. Por isso `Math.random()` não serve em nenhum dos dois
// caminhos daqui — ele não é criptográfico e é semeado de forma que dá
// para reconstruir.
//
// `crypto.randomUUID` resolve numa linha, mas só existe em contexto
// seguro e a partir de navegadores relativamente novos (Safari 15.4, de
// 2022). Este app já foi pego uma vez confiando em recurso novo demais:
// o `appearance: base-select` do dropdown, que o navegador do dono não
// tinha. A reserva abaixo usa `getRandomValues`, que é bem mais antigo e
// igualmente criptográfico.
export function uuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();

  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  // Os dois carimbos que fazem dele um v4: a versão no décimo-sétimo
  // dígito e a variante nos dois bits altos do nono byte.
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;

  const hex = [...b].map((n) => n.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
