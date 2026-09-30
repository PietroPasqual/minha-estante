// ---------- a resposta que chega depois da troca de conta ----------
// Toda carga do app tem a mesma forma: lê `get().user`, vai à rede,
// espera, e escreve o resultado com `set()`. Entre o "vai" e o "escreve"
// a pessoa pode ter saído e entrado com outra conta — e o `set()` põe os
// dados de quem saiu na sessão de quem entrou.
//
// Não é hipótese: `setUser` limpa dezoito chaves de estado justamente
// porque a estante de quem saiu não pode ficar na tela. Uma resposta
// atrasada desfaz essa limpeza sozinha, e o `useAuth` já fecha essa
// mesma corrida com um `vivo` — mas só para o perfil dele.
//
// Isto é aquele `vivo`, para quem vive na loja: chame ANTES do primeiro
// `await` e pergunte antes de cada `set`.
//
//   const minha = guardaDeConta(get);
//   const obras = await listarObras(user.id);
//   if (!minha()) return;      // outra conta entrou enquanto isto voava
//   set({ obras });
//
// Compara o ID, e não o objeto: o Supabase entrega um `user` novo a cada
// renovação de token, e comparar referência faria a guarda recusar
// respostas legítimas de hora em hora.

/**
 * @param {() => { user?: { id?: string } | null, versaoDaSessao?: number }} get o `get` da fatia
 * @returns {() => boolean} verdadeiro enquanto a conta for a mesma
 */
export function guardaDeConta(get) {
  const dono = get().user?.id ?? null;
  const versao = get().versaoDaSessao;
  return () => (get().user?.id ?? null) === dono && get().versaoDaSessao === versao;
}
