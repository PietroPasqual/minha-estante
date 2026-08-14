import { normalizar } from "./helpers";

// ---------- A paleta de comandos: a regra, sem tela ----------
// Digitar filtra obras por nome e comandos por rótulo; o que sai daqui é
// a lista já pronta para desenhar. Fica separado do componente porque a
// pergunta "o que aparece quando se digita X?" é a parte que precisa de
// teste e de medição — o resto é um `<input>` e uma `<ul>`.
//
// Sem `cmdk` e sem biblioteca nenhuma: a lista é um `filter` sobre as
// obras mais um array fixo de comandos.
//
// ---------- por que substring, e não fuzzy ----------
// Fuzzy ("brsk" achar "Berserk") é o que essas paletas costumam vender,
// e é o primeiro item da lista do que NÃO entra agora. Ele muda o
// ranqueamento inteiro — passa a existir "melhor resultado", e aí a
// ordem da lista deixa de ser a da estante e vira pontuação. Isso é uma
// decisão de produto que ninguém pediu, e desfazer depois é pior que
// acrescentar. Substring normalizada já acha "berserk" digitando "serk".
//
// O `normalizar` é o mesmo do resto do app (helpers.js) — acento, caixa
// e pontuação —, e ele continua sendo a definição única: aqui ninguém
// escreve uma segunda, que é a lição que o lib/generos.js já pagou.
//
// O que esta função acrescenta em cima dele é uma linha: tirar também os
// espaços dos DOIS lados antes de comparar. Não é preciosismo, é um
// defeito que o teste pegou. O `normalizar` troca pontuação por ESPAÇO,
// então "Re:Zero" vira "re zero" — e quem digita "rezero", que é como o
// nome se lê, não achava nada. Compactar é estritamente mais permissivo:
// tudo que casava antes continua casando, porque tirar os mesmos
// caracteres dos dois lados preserva a continuidade do trecho.
const chave = (s) => normalizar(s).replace(/ /g, "");

// ---------- o teto, e por que ele é a resposta de desempenho ----------
// O dono pediu que a paleta aguente uma estante de ~5.000 obras sem
// travar. Filtrar 5.000 textos é barato; DESENHAR 5.000 linhas a cada
// tecla é o que trava — e é por isso que o conserto é um teto de
// resultados, não uma lista virtualizada.
//
// O teto tem um segundo efeito, que é o que faz a busca sair barata: com
// ele dá para PARAR de varrer assim que a lista enche. Digitar uma letra
// comum (o caso frequente) encerra depois de umas poucas dezenas de
// obras, não de cinco mil. Só um termo raro percorre a estante inteira, e
// aí é uma passada de comparação de texto — medido, ver paleta.test.js.
//
// Oito é o que cabe na altura da paleta sem ela virar uma segunda
// estante. Quem quer ver tudo tem a busca da barra, que é onde a lista
// inteira faz sentido.
//
// ---------- e o teto vale só para as OBRAS ----------
// Os comandos são um array fixo de menos de dez, escrito à mão: eles não
// podem crescer sozinhos e nunca foram o problema de desempenho. Capar
// os dois juntos custou um defeito na primeira versão — com nove
// comandos e teto oito, o último ("Ir para o perfil") não aparecia ao
// abrir, e a tela de campo vazio existe justamente para mostrar tudo o
// que a paleta sabe fazer. O teste pegou.
export const TETO = 8;

// ---------- o que aparece com o campo vazio ----------
// Os comandos, e não as obras. Abrir a paleta e ver oito obras quaisquer
// (as primeiras da estante, que não significam nada) ensina menos do que
// ver o que ela SABE fazer — e é a única chance de alguém descobrir que
// existe "Sortear" sem ir procurar no menu.
export function filtrar({ termo, obras, comandos, teto = TETO }) {
  const alvo = chave(termo);
  const listaComandos = comandos || [];
  const listaObras = obras || [];

  if (!alvo) return [...listaComandos];

  // Comandos primeiro, e inteiros: são o que a paleta faz de próprio, e
  // uma obra chamada "Estatísticas" não deve empurrar o comando de mesmo
  // nome para fora da lista.
  const achados = listaComandos.filter((c) => chave(c.rotulo).includes(alvo));

  let obrasAchadas = 0;
  for (const o of listaObras) {
    if (!o || !o.name) continue;
    if (!chave(o.name).includes(alvo)) continue;
    achados.push({ tipo: "obra", id: o.id, rotulo: o.name, obra: o });
    // a saída ANTES de olhar a próxima obra: é isto que faz uma estante
    // de 5.000 custar o mesmo que uma de 40 no caso comum
    if (++obrasAchadas >= teto) break;
  }

  return achados;
}

// ---------- andar na lista ----------
// Separado por ser a regra que mais se erra à mão: a lista muda de
// tamanho a cada tecla, e um índice que não dá a volta (ou que sobra da
// lista anterior) deixa a seta parada ou apontando para o vazio.
export function andar(indice, passo, quantos) {
  if (!quantos) return 0;
  return (((indice + passo) % quantos) + quantos) % quantos;
}
