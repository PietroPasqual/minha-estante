// ---------- há algo digitado e não salvo em algum painel? ----------
// No celular, o painel é a tela inteira, e quem guarda essa pergunta é o
// próprio painel: ele pergunta "Descartar alterações?" no botão de
// voltar. No computador o índice fica AO LADO do painel, e tocar em
// outra linha troca o painel por baixo do formulário — sem passar pelo
// botão de voltar de ninguém. Alguém fora do painel precisa saber que
// há rascunho, e esse alguém é a `ConfiguracoesTab`.
//
// Estado de módulo, e não da loja: nada fora desta tela pergunta isso,
// e pôr na loja faria todo assinante redesenhar a cada tecla digitada no
// nome. É a mesma escolha do `perfil:modulo:*` do `Modulo.jsx`.
let sujo = false;

export const marcarRascunho = (valor) => {
  sujo = Boolean(valor);
};

export const haRascunho = () => sujo;
