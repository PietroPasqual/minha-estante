import { useStore } from "../store/useStore";

// ---------- de quem é a cor desta tela ----------
// O acento é do DONO da estante que está aberta: entrar no perfil de
// alguém pinta a tela com a cor dessa pessoa; sair devolve a minha. Não
// há nada a "limpar" na saída — o valor é recalculado a cada desenho, e
// quando não há ninguém aberto ele é o meu de novo.
//
// A ordem importa: `amigoPerfilAberto` ganha de `amigoAberto` porque é
// possível ter a estante de alguém aberta por baixo e abrir o perfil
// de outra pessoa por cima; quem está NA FRENTE manda na cor.
//
// Enquanto a aparência não chegou do banco — ou num banco sem a
// migração, onde ela nunca chega — a cor é `undefined`, o
// `estiloDeAcento` devolve `undefined`, e a tela fica com o vermelho
// de sempre. É o mesmo padrão de quem não escolheu cor nenhuma.
//
// ---------- por que um hook, e não uma conta na HomePage ----------
// A HomePage pinta o `#app-view` com esta cor, e tudo o que nasce DENTRO
// dele herda. Só que os modais (estatísticas, histórico, roleta, guia,
// sessão de leitura...) nascem ao LADO da HomePage, na raiz do `App`, e
// ficavam no vermelho do app qualquer que fosse a cor escolhida — foi a
// foto das estatísticas. O `App` embrulha esses modais com a mesma cor,
// e a conta de quem é o dono dela mora aqui para não existir duas vezes.

/** O id da cor (lib/paletaPerfil.js) de quem é dono da tela aberta. */
export function useCorDaTela() {
  const aparencias = useStore((s) => s.aparencias);
  const minhaCor = useStore((s) => s.perfil && s.perfil.cor_destaque);
  const amigoAberto = useStore((s) => s.amigoAberto);
  const amigoPerfilAberto = useStore((s) => s.amigoPerfilAberto);
  const visitado = amigoPerfilAberto || amigoAberto;
  return visitado ? (aparencias[visitado.id] || {}).cor : minhaCor;
}
