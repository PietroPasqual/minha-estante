// @ts-check

// ---------- Os módulos do perfil, e quais estão escondidos ----------
// O perfil é uma pilha de blocos. Alguns são `<Modulo>` desde antes desta
// fase (diário, favoritos, amigos), outros nasceram aqui. A partir da
// Etapa 5 cada um tem um `id`, e é por esse id que a pessoa vai poder
// reordená-los (Etapa 8) e escondê-los.
//
// ---------- por que este arquivo existe antes da Etapa 8 ----------
// Porque esconder chegou antes de reordenar: o "Não mostrar" do "Lendo
// agora" (Etapa 5) e o das vitrines (Etapa 6) precisam do mesmo lugar
// para gravar. Escrever a lista duas vezes — uma agora, outra na Etapa 8
// — seria escrever duas listas.
//
// A lista fechada existe também no banco, em `modulo_valido`
// (supabase/perfil-fase-2.sql), e as duas são comparadas por
// `lib/listas-e-sql.test.js`.

/**
 * O marcador que separa o que aparece do que está escondido.
 *
 * ---------- por que um marcador, e não uma coluna nova ----------
 * `ordem_modulos` é um `text[]` e já tem a trava certa: nada repetido,
 * todo id conhecido. Faltava dizer "este aqui a pessoa desligou".
 *
 * Ausência não serve para isso, e é decisão registrada no próprio SQL:
 * um módulo que NASCE depois de alguém salvar a ordem também está
 * ausente, e ele tem de aparecer — senão o recurso novo nasceria
 * escondido justamente para quem mais usou a personalização. Ausente
 * quer dizer "sem opinião", não "não quero".
 *
 * Então o array ganha duas partes, e o marcador é a divisa:
 *
 *   ['destaques', 'streak', 'ocultos', 'no-ar']
 *    └─ aparecem, nesta ordem ─┘         └ escondido ┘
 *
 * Custa um id a mais na lista fechada do banco, e nada mais: continua
 * uma coluna, um CHECK de repetição, um CHECK de id conhecido.
 */
export const OCULTOS = "ocultos";

// ---------- as duas famílias ----------
// "identidade" é quem a pessoa é e o que está acontecendo agora;
// "acervo" é o que ela já leu. O Perfil desenha as duas separadas por um
// cabeçalho, e a Etapa 8 não vai deixar arrastar um módulo de uma para a
// outra — misturar "Lendo agora" com as estatísticas desfaria a única
// hierarquia que a tela tem.
//
// A ORDEM desta lista é a ordem padrão de quem nunca mexeu em nada.
export const MODULOS = [
  { id: "destaques", familia: "identidade", rotulo: "Destaques" },
  { id: "streak", familia: "identidade", rotulo: "Sequência" },
  { id: "titulo", familia: "identidade", rotulo: "Título" },
  { id: "no-ar", familia: "identidade", rotulo: "Em exibição agora" },
  { id: "lendo-agora", familia: "identidade", rotulo: "Lendo agora" },
  { id: "obra-da-vez", familia: "identidade", rotulo: "Obra da vez" },
  { id: "stats-anime", familia: "acervo", rotulo: "Anime, séries & filmes" },
  { id: "stats-manga", familia: "acervo", rotulo: "Mangá & livros" },
  { id: "diario", familia: "acervo", rotulo: "Diário" },
  { id: "favoritos", familia: "acervo", rotulo: "Obras favoritas" },
  { id: "amigos", familia: "acervo", rotulo: "Amigos" },
  { id: "maratona", familia: "acervo", rotulo: "Maior maratona" },
  { id: "lista-destaque", familia: "acervo", rotulo: "Lista em destaque" },
  { id: "depoimentos", familia: "acervo", rotulo: "Depoimentos" },
];

export const IDS_DOS_MODULOS = MODULOS.map((m) => m.id);

// O que o banco aceita dentro de `ordem_modulos`: os módulos MAIS o
// marcador. Separado de `IDS_DOS_MODULOS` de propósito — "ocultos" não é
// um bloco do perfil, e nenhuma tela deve desenhá-lo.
export const IDS_ACEITOS = [...IDS_DOS_MODULOS, OCULTOS];

/** @param {string[]|null|undefined} ordem */
const comoLista = (ordem) =>
  Array.isArray(ordem) ? ordem.filter((x) => typeof x === "string") : [];

/**
 * A pessoa desligou este módulo?
 *
 * Nulo, vazio ou sem o marcador: nada está escondido — que é o estado de
 * quem nunca abriu esta tela, e é o estado de todo mundo hoje.
 *
 * @param {string[]|null|undefined} ordem  `perfis.ordem_modulos`
 * @param {string} id
 */
export function estaOculto(ordem, id) {
  const lista = comoLista(ordem);
  const divisa = lista.indexOf(OCULTOS);
  return divisa !== -1 && lista.indexOf(id, divisa + 1) !== -1;
}

/**
 * Liga ou desliga um módulo, devolvendo o `ordem_modulos` novo.
 *
 * Devolve `null` quando não sobra nada para guardar — e `null` é
 * exatamente "como era antes", que é o que a coluna quer dizer vazia.
 * Gravar `[]` guardaria uma opinião que ninguém tem.
 *
 * ---------- mostrar de novo devolve ao lugar padrão ----------
 * Voltar a mostrar TIRA o id da lista em vez de reinseri-lo entre os
 * visíveis. Sem isso, ligar um módulo o jogaria para o começo ou para o
 * fim da família — um movimento que ninguém pediu, no meio de um clique
 * que era só de ligar. Ausente é "sem opinião", e sem opinião ele cai no
 * lugar de sempre.
 *
 * @param {string[]|null|undefined} ordem
 * @param {string} id
 * @param {boolean} visivel
 * @returns {string[]|null}
 */
export function definirVisibilidade(ordem, id, visivel) {
  const lista = comoLista(ordem);
  const divisa = lista.indexOf(OCULTOS);
  // Só o pedaço escondido perde o id: um id que esteja na parte de cima
  // é a ordem que a pessoa escolheu, e ligar o que já está ligado não
  // pode desfazê-la.
  const sem = lista.filter((x, i) => !(x === id && divisa !== -1 && i > divisa));

  let nova = sem;
  if (!visivel) {
    const so = nova.filter((x) => x !== id);
    nova = so.includes(OCULTOS) ? [...so, id] : [...so, OCULTOS, id];
  }

  // O marcador sozinho no fim não esconde nada e não diz nada: sai.
  const fim = nova.indexOf(OCULTOS);
  if (fim === nova.length - 1) nova = nova.slice(0, fim);

  return nova.length ? nova : null;
}
