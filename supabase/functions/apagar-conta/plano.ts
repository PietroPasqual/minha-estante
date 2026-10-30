// ============================================================
//  Apagar a conta — as decisões, sem o Deno e sem a rede
//
//  Este arquivo existe para a parte difícil ser testável. O `index.ts`
//  ao lado é a casca: lê o token, chama o Supabase e devolve JSON. Toda
//  decisão que dá para errar mora aqui, e roda na suíte do projeto.
//
//  O plano inteiro está em `supabase/EXCLUSAO-DE-CONTA.md`. O que segue
//  são as partes dele que viram código.
// ============================================================

/** Os baldes onde a pessoa tem pasta própria. */
// `banners` entrou com o banner do perfil (storage-completo.sql): sem
// ele aqui, apagar a conta deixaria a faixa da pessoa no balde público.
export const BALDES = ["avatars", "banners", "capas"] as const;

/** A pasta da pessoa dentro de um balde. */
export const pastaNoBalde = (uid: string) => `${uid}/`;

// ---------- a capa que um amigo copiou ----------
// DECIDIDO em 03/09/2026 (seção 4.1): aceita-se a imagem quebrada, e a
// capa vira `null` na obra de quem copiou. A obra continua inteira — sai
// só a capa, e ela volta com um toque em "buscar capa".
//
// A ORDEM aqui não é detalhe. O `update` vem ANTES de apagar os
// arquivos: se viesse depois e a função morresse no meio, sobraria obra
// apontando para arquivo que já não existe — quebrado E sem conserto
// automático. Na ordem certa, uma falha no meio deixa capa nula com
// arquivo ainda no lugar, que é o estado inofensivo.
export const padraoDaCapa = (uid: string) => `%/capas/${uid}/%`;

// ---------- o que precisa dar certo para o Auth poder morrer ----------
// Seção 5: a função continua depois de uma falha e devolve a lista do
// que não deu, mas NÃO apaga o usuário do Auth se algo essencial falhou
// — a pessoa entra de novo e repete, e a segunda tentativa encontra
// menos coisa, porque todo passo é idempotente por construção.
//
// Arquivo órfão no Storage é o único resto tolerável: ninguém o alcança
// depois que a obra some, e a faxina do `limpar-storage.sql` o pega. Por
// isso `storage` não está nesta lista.
export const ESSENCIAIS = ["capas_anuladas", "denuncias_anonimizadas"] as const;

export type Passo = (typeof ESSENCIAIS)[number] | "storage" | "auth";

export interface Resultado {
  apagado: Passo[];
  faltou: Passo[];
}

/**
 * O Auth só pode ser apagado quando todo passo essencial deu certo.
 *
 * Escrito como pergunta separada porque é a decisão mais cara de errar
 * do arquivo inteiro: apagar o Auth cedo demais deixa arquivos e linhas
 * órfãos sem ninguém que possa alcançá-los — a pessoa não entra mais
 * para tentar de novo.
 */
export function podeApagarOAuth(feitos: readonly Passo[]): boolean {
  return ESSENCIAIS.every((passo) => feitos.includes(passo));
}

/**
 * A identidade vem do `sub` do token, e de nenhum outro lugar.
 *
 * Nunca de um `user_id` no corpo: com `verify_jwt` ligado, o gateway
 * garante que o token é válido, mas não que o corpo diz a verdade.
 * Qualquer pessoa logada mandaria o id de outra e apagaria a conta dela.
 */
export function contaAApagar(sub: string | null, corpo: unknown): string | null {
  if (typeof sub !== "string" || !sub) return null;
  // O corpo é ignorado de propósito. O parâmetro existe para este
  // comentário ter onde morar e para o teste poder provar que mandar
  // `user_id` de outra pessoa não muda nada.
  void corpo;
  return sub;
}
