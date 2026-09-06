// ---------- o estado da mensagem da entrada, como dado ----------
// Arquivo separado do componente de propósito: o `react-refresh` avisa,
// com razão, que um módulo que exporta componente E função perde o
// recarregamento a quente. O porquê de a mensagem ter estado — e não ser
// uma string solta — está no `MensagemDaEntrada.jsx`, que é quem desenha.

/**
 * Erro que impede: interrompe a leitura.
 *
 * Os `campos` dizem ONDE olhar, e são a metade que faltava. "Esse e-mail
 * já tem conta" aparecia embaixo do botão, e os quatro campos acima
 * continuavam com a mesma cara — a frase dizia o que houve e a tela não
 * dizia onde. Lista vazia é o erro que não é de campo nenhum (rede,
 * limite de tentativas): aí nada é marcado, porque mandar consertar o que
 * está certo é pior do que não apontar nada.
 */
export const erroDeEntrada = (texto, campos = []) => ({ tipo: "err", texto, campos });
/**
 * Deu certo — e nesta tela isso sempre quer dizer "o resto acontece FORA
 * do app".
 *
 * São dois sucessos, e os dois mandam para a caixa de entrada: "Conta
 * criada! Confira seu email se for pedido." e "Enviamos um link de
 * recuperação para você@email.com". O terceiro sucesso possível — entrar
 * — não mostra mensagem nenhuma: o app troca de tela.
 *
 * Por isso não há um `ok` leve e um `ok` pesado. Um sinalizador que vale
 * `true` nas duas únicas chamadas é uma escolha que ninguém faz, e o
 * `.auth-msg.ok` pode carregar o peso direto. Se um dia aparecer um
 * sucesso que continue aqui dentro, ele é que traz a distinção junto.
 *
 * O que muda em relação ao que havia: a frase saía com os mesmos 13px de
 * "Entrando…", e as duas não são o mesmo tipo de coisa — uma é progresso,
 * a outra é o fim do caminho dentro do app.
 */
export const okDeEntrada = (texto) => ({ tipo: "ok", texto });
/** "Estou trabalhando": anunciado sem interromper. */
export const trabalhandoNaEntrada = (texto) => ({ tipo: "trabalhando", texto });
