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
//
// ---------- `podeEsconder`, e a honestidade sobre ele ----------
// Hoje TODOS os catorze são `true`, e um campo que nunca é falso é
// exatamente o tipo de coisa que apodrece. Ele está aqui assim mesmo por
// um motivo concreto: sem ele, o `OrdemModulosModal` precisaria escrever
// "todos podem" dentro de si, e o dia em que houver a primeira exceção a
// regra estaria na tela em vez de estar na lista — que é onde o resto
// das regras destes blocos mora.
//
// O `depoimentos` (Etapa 10) era o primeiro candidato a `false` — texto
// que OUTRA pessoa escreveu —, e ficou `true`, com motivo: esconder o
// BLOCO não apaga nem esconde depoimento nenhum (eles continuam no banco
// e o dono continua moderando pela aba), só tira a vitrine do perfil. É
// a mesma pergunta de esconder "Amigos": o dono decide o que a página
// dele mostra, e quem escreveu não perde o que escreveu. O que o dono
// NÃO pode é editar o texto do outro, e isso mora no gatilho do banco.
export const MODULOS = [
  { id: "destaques", familia: "identidade", rotulo: "Destaques", podeEsconder: true },
  { id: "streak", familia: "identidade", rotulo: "Sequência", podeEsconder: true },
  { id: "titulo", familia: "identidade", rotulo: "Título", podeEsconder: true },
  { id: "no-ar", familia: "identidade", rotulo: "Em exibição agora", podeEsconder: true },
  { id: "lendo-agora", familia: "identidade", rotulo: "Lendo agora", podeEsconder: true },
  { id: "obra-da-vez", familia: "identidade", rotulo: "Obra da vez", podeEsconder: true },
  { id: "stats-anime", familia: "acervo", rotulo: "Anime, séries & filmes", podeEsconder: true },
  { id: "stats-manga", familia: "acervo", rotulo: "Mangá & livros", podeEsconder: true },
  { id: "diario", familia: "acervo", rotulo: "Diário", podeEsconder: true },
  { id: "favoritos", familia: "acervo", rotulo: "Obras favoritas", podeEsconder: true },
  { id: "amigos", familia: "acervo", rotulo: "Amigos", podeEsconder: true },
  { id: "maratona", familia: "acervo", rotulo: "Maior maratona", podeEsconder: true },
  { id: "lista-destaque", familia: "acervo", rotulo: "Lista em destaque", podeEsconder: true },
  { id: "depoimentos", familia: "acervo", rotulo: "Depoimentos", podeEsconder: true },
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

/**
 * Os módulos de uma família, na ordem em que devem ser desenhados, já
 * sem os escondidos.
 *
 * ---------- as três regras, e a que quase deu errado ----------
 *
 * 1. **Id desconhecido é ignorado.** Ele chega de um banco à frente do
 *    app (a pessoa usou a versão nova em outro aparelho) ou de alguém
 *    escrevendo direto na API. Desenhar nada é a única resposta
 *    possível; derrubar a tela não é.
 *
 * 2. **Família não se mistura.** Um id de "acervo" salvo no meio dos de
 *    "identidade" fica onde a família dele manda. A separação é a única
 *    hierarquia que a tela tem, e o modal também não deixa atravessá-la.
 *
 * 3. **Módulo que a pessoa nunca posicionou entra no FIM dos
 *    visíveis** — e "fim dos visíveis" não é "fim do array". Esta é a
 *    que quase deu errado: depois do marcador `ocultos` tudo está
 *    escondido, então acrescentar no fim do array faria um módulo NOVO
 *    nascer desligado justamente para quem mais mexeu na personalização.
 *    É o oposto do que a Etapa 8 promete, e é por isso que este código
 *    corta o array no marcador antes de qualquer coisa.
 *
 * @param {string[]|null|undefined} ordem  `perfis.ordem_modulos`
 * @param {"identidade"|"acervo"} [familia]  sem ela, todas
 * @returns {string[]} ids, na ordem de desenho
 */
export function modulosVisiveis(ordem, familia) {
  const lista = comoLista(ordem);
  const divisa = lista.indexOf(OCULTOS);
  // Regra 3: o que vale como "ordem escolhida" é só o pedaço de cima.
  const escolhidos = divisa === -1 ? lista : lista.slice(0, divisa);

  const daFamilia = MODULOS.filter((m) => !familia || m.familia === familia);
  const conhecidos = new Set(daFamilia.map((m) => m.id));

  // Regras 1 e 2 de uma vez: o que não é desta família (ou não existe)
  // não entra. E o repetido entra uma vez só — um array com id repetido é
  // recusado pelo banco, mas não pela rede, e desenhar o mesmo módulo
  // duas vezes duplicaria as chaves do React.
  //
  // Um laço, e não um `filter` com efeito colateral dentro: o
  // `!vistos.has(id) && vistos.add(id)` funciona (o `add` devolve o
  // próprio Set, que é verdadeiro) e é ilegível.
  const vistos = new Set();
  const emOrdem = [];
  for (const id of escolhidos) {
    if (!conhecidos.has(id) || vistos.has(id)) continue;
    vistos.add(id);
    emOrdem.push(id);
  }

  // Regra 3: os que sobraram, na ordem do catálogo, no fim.
  const novos = daFamilia
    .filter((m) => !vistos.has(m.id) && !estaOculto(ordem, m.id))
    .map((m) => m.id);

  return [...emOrdem, ...novos];
}

/**
 * A lista que o `OrdemModulosModal` edita: TODOS os módulos de uma
 * família na ordem atual, cada um sabendo se está visível.
 *
 * Os escondidos vão para o fim, na ordem do catálogo — e não na ordem em
 * que foram desligados, que é acidente e não escolha.
 *
 * @param {string[]|null|undefined} ordem
 * @param {"identidade"|"acervo"} [familia]
 * @returns {{ id: string, rotulo: string, visivel: boolean, podeEsconder: boolean }[]}
 */
export function modulosParaEditar(ordem, familia) {
  const visiveis = modulosVisiveis(ordem, familia);
  const daFamilia = MODULOS.filter((m) => !familia || m.familia === familia);
  const porId = new Map(daFamilia.map((m) => [m.id, m]));

  const linhas = visiveis.flatMap((id) => {
    const m = porId.get(id);
    return m ? [{ id, rotulo: m.rotulo, visivel: true, podeEsconder: m.podeEsconder }] : [];
  });
  const escondidos = daFamilia
    .filter((m) => !visiveis.includes(m.id))
    .map((m) => ({ id: m.id, rotulo: m.rotulo, visivel: false, podeEsconder: m.podeEsconder }));

  return [...linhas, ...escondidos];
}

/**
 * Grava uma ordem nova de UMA família, preservando a outra.
 *
 * ---------- os DOIS lados precisam ser ditos ----------
 * A primeira versão recebia só os visíveis e deduzia o resto. Parecia
 * mais limpo e estava errado, porque as duas coisas que "não estão nos
 * visíveis" não são a mesma: um módulo que a pessoa DESLIGOU tem de ir
 * para depois do marcador, e um módulo que ela nunca posicionou tem de
 * ficar ausente — ausente é "sem opinião", e é o que faz um módulo novo
 * nascer aparecendo.
 *
 * Deduzindo, esconder um bloco no modal simplesmente não gravava nada:
 * ele saía dos visíveis, ninguém o punha nos escondidos, e ele voltava a
 * aparecer no desenho seguinte. O teste do modal pegou isso.
 *
 * ---------- e por que a outra família precisa ser preservada ----------
 * Porque o modal edita uma de cada vez, e `ordem_modulos` é uma coluna
 * só. Salvar apenas o que está na tela apagaria a ordem que a pessoa
 * escolheu para a outra metade do perfil — sem erro nenhum, que é o pior
 * jeito de falhar.
 *
 * @param {string[]|null|undefined} ordem  o valor atual
 * @param {string[]} visiveis  os ids desta família que aparecem, na ordem nova
 * @param {string[]} escondidos  os ids desta família que a pessoa desligou
 * @param {"identidade"|"acervo"} familia
 * @returns {string[]|null} o `ordem_modulos` novo, ou `null` para "sem opinião"
 */
export function definirOrdem(ordem, visiveis, escondidos, familia) {
  const lista = comoLista(ordem);
  const divisa = lista.indexOf(OCULTOS);
  const antesSalvos = divisa === -1 ? lista : lista.slice(0, divisa);
  const jaEscondidos = divisa === -1 ? [] : lista.slice(divisa + 1);

  const daFamilia = new Set(MODULOS.filter((m) => m.familia === familia).map((m) => m.id));

  // ---------- a outra família mantém as POSIÇÕES relativas ----------
  // Intercalar as duas famílias no array não muda nada no desenho (cada
  // zona filtra a sua), mas um array que mistura as duas ordens é
  // ilegível no banco. Então: a outra família primeiro, esta depois.
  const daOutra = antesSalvos.filter((id) => !daFamilia.has(id));
  const escondidosDaOutra = jaEscondidos.filter(
    (id) => !daFamilia.has(id) && !visiveis.includes(id)
  );

  const todosEscondidos = [...escondidosDaOutra, ...escondidos.filter((id) => daFamilia.has(id))];
  const nova = [...daOutra, ...visiveis];
  const completa = todosEscondidos.length ? [...nova, OCULTOS, ...todosEscondidos] : nova;
  return completa.length ? completa : null;
}

/**
 * Onde um módulo aparece no perfil: visível ou não, e em que posição da
 * família dele. É o que o selo ao lado dos cartões de Aparência diz
 * ("Visível · 2º bloco em Você"), para a pessoa não ter de abrir o
 * "Arrumar o perfil" só para descobrir se aquilo que está configurando
 * aparece.
 *
 * @param {string[]|null|undefined} ordem  `perfis.ordem_modulos`
 * @param {string} id
 * @returns {{ visivel: boolean, posicao: number, familia: string } | null}
 */
export function posicaoDoModulo(ordem, id) {
  const m = MODULOS.find((x) => x.id === id);
  if (!m) return null;
  const familia = /** @type {"identidade"|"acervo"} */ (m.familia);
  const linhas = modulosParaEditar(ordem, familia);
  const i = linhas.findIndex((l) => l.id === id);
  return { visivel: linhas[i].visivel, posicao: i + 1, familia: m.familia };
}
