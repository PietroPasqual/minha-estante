// ---------- A lista que não pula embaixo do dedo ----------
// A estante é ordenada por "Recentes", e marcar um capítulo carimba o
// `updated_at` da obra: ela sobe para o topo NA HORA, enquanto o dedo
// ainda está em cima dela. O relato do dono: "quando vão para o topo a
// gente não vai junto e fica meio perdido nesse meio tempo, sendo
// necessário ter que subir".
//
// É o defeito clássico de lista viva: quem mexeu no item quinze
// continua olhando para a posição quinze, que agora tem OUTRA obra —
// e o próximo toque cai na obra errada. Ler dez capítulos seguidos
// vira dez saltos, e um rolar de volta a cada um.
//
// ---------- as duas saídas, e por que esta ----------
// Ou a tela SEGUE o card que subiu (rolar junto), ou o card NÃO SOBE
// enquanto você está ali. Rolar junto conserta o "onde ele foi parar" e
// não conserta o resto: a lista inteira anda embaixo dos outros dedos,
// e num aparelho com rolagem por inércia a briga entre o dedo e o
// programa é pior que o salto. O dono ofereceu as duas ("seguir quando
// sobe ou não subir") e esta é a que não briga com ninguém.
//
// ---------- o que exatamente fica congelado ----------
// A POSIÇÃO, e só ela. O conteúdo do card continua vivo: o número do
// capítulo muda, a barra anda, o status troca, a obra some se for
// arquivada. O que não acontece é a obra trocar de lugar por causa de
// uma edição sua.
//
// O retrato é descartado sozinho em toda fronteira natural:
//
//   - mudou o contexto  aba, busca, tipo, tags, nota mínima, ordenação
//                       ou o "ver arquivadas" — a lista é outra, e
//                       ordenar do zero é o que se espera;
//   - mudou o CONJUNTO  entrou ou saiu obra da lista. Uma obra nova tem
//                       de aparecer no topo (em "Recentes") ou no lugar
//                       dela (em A–Z): esconder o que você acabou de
//                       cadastrar seria pior que o salto;
//   - saiu da estante   `esquecerOrdem` no desmonte da tela. Voltar do
//                       Social ou do Perfil traz a ordem de verdade,
//                       com o que você leu no topo.
//
// Fora dessas, a ordem da tela é a do retrato. É por isso que ele mora
// aqui, num módulo, e não num `useRef`: TRÊS componentes chamam o
// `useObrasFiltradas` (a estante, a barra e a camada de filtros), e um
// retrato por componente faria a contagem discordar da lista.

let retrato = null;

// A chave do contexto: o que, mudando, torna a ordem antiga sem
// sentido. `ordem` está dentro porque trocar "Recentes" por "A–Z" é
// justamente pedir uma ordem nova.
export function chaveDoContexto({
  aba = "todos",
  busca = "",
  tipo = "",
  tags = [],
  modoTag = "e",
  notaMin = 0,
  ordem = "recent",
  mostrarArquivadas = false,
} = {}) {
  return JSON.stringify([
    aba,
    busca,
    tipo,
    [...tags].sort(),
    modoTag,
    notaMin,
    ordem,
    mostrarArquivadas,
  ]);
}

// Mesmo conjunto de obras, em qualquer ordem. Comparar CONJUNTO e não
// sequência é o ponto: a sequência muda a cada capítulo marcado (é o
// defeito), o conjunto só muda quando entra ou sai obra.
const mesmoConjunto = (a, b) => {
  if (a.length !== b.length) return false;
  const dela = new Set(a);
  return b.every((id) => dela.has(id));
};

/**
 * Devolve a lista na ordem do retrato, ou tira um retrato novo.
 * @template {{ id: string }} T
 * @param {T[]} lista já filtrada e ordenada
 * @param {string} chave de `chaveDoContexto`
 * @returns {T[]}
 */
export function ordemEstavel(lista, chave) {
  const ids = lista.map((o) => o.id);
  if (!retrato || retrato.chave !== chave || !mesmoConjunto(retrato.ids, ids)) {
    retrato = { chave, ids };
    return lista;
  }
  const posicao = new Map(retrato.ids.map((id, i) => [id, i]));
  // `[...lista]` porque `sort` mexe no array recebido, e o de quem
  // chama já é uma cópia dele mesmo — mas depender disso é depender do
  // arquivo do lado não mudar.
  return [...lista].sort((a, b) => posicao.get(a.id) - posicao.get(b.id));
}

// Joga o retrato fora: a próxima leitura ordena do zero. Chamado ao
// sair da estante e ao carregar a lista do servidor.
export function esquecerOrdem() {
  retrato = null;
}
