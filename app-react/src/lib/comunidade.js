// ---------- O selo da nota da comunidade ----------
// A média que os OUTROS usuários do Estanty deram à obra. Quem calcula é
// o banco (supabase/notas-comunidade.sql); aqui só se decide o que vira
// texto na tela.
//
// Existe como lib e não dentro do Card pelo motivo de sempre: o card não
// é o único lugar que vai querer mostrar isto (a sugestão de mangá é o
// próximo), e a segunda cópia é onde as duas versões começam a divergir.

import { fmtChap } from "./helpers";

// ---------- o mínimo NÃO é conferido aqui, e isso é de propósito ----------
// O `having count(*) >= 3` mora dentro da função `security definer`, e o
// comentário do SQL explica por quê: se o mínimo pudesse ser pedido pelo
// cliente, qualquer um chamaria a função direto (a chave anon é pública
// por natureza) e leria a nota de uma obra avaliada por UMA pessoa — que
// num catálogo pequeno é a nota daquela pessoa.
//
// Repetir o número aqui seria uma segunda cópia da mesma regra, e as
// duas cópias divergem: no dia em que o mínimo do banco mudar, este
// arquivo esconderia linhas que o banco resolveu mandar. Uma linha que
// chegou é uma linha que passou pelo mínimo — não há o que reconferir.
//
// O que se confere é o TIPO: `media` vem do PostgREST como número ou
// como string (`numeric` viaja em texto), e um NaN aqui desenharia
// "★ NaN · 12" no card.
export function seloDaComunidade(nota) {
  if (!nota) return null;

  const media = Number(nota.media);
  const n = Number(nota.n);
  if (!Number.isFinite(media) || media <= 0) return null;
  if (!Number.isFinite(n) || n < 1) return null;

  return {
    // "★ 7.4 · 12". O `· 12` é quanta gente — média de três pessoas e
    // média de duzentas não são a mesma informação, e sem o número o
    // selo pediria confiança que ele não pode dar.
    texto: `★ ${fmtChap(media)} · ${n}`,
    // O `title` do card é dica de mouse e não chega a quem usa leitor de
    // tela nem a quem está no celular. Este texto vai no `aria-label`, e
    // é o único lugar onde a diferença entre os dois ★ do card fica
    // escrita: um é a SUA nota, o outro é a dos outros.
    descricao: `Nota ${fmtChap(media)} de 10 entre ${n} ${n === 1 ? "usuário" : "usuários"} do Estanty`,
  };
}
