// ---------- Fatia: interface ----------
// Tudo que só existe porque há uma TELA: qual aba está aberta, quais
// modais, os filtros, a seleção múltipla e o aviso flutuante.
//
// A DIVISÃO É POR CHAVE, NÃO PELOS COMENTÁRIOS ANTIGOS
// O `useStore` tinha um bloco marcado `// --- UI ---` que, na prática,
// guardava oito coisas que não são de interface: `naoLidas`, `atividade`,
// `obrasAmigos` e `visitas` são de social; `leituras`, `streak`, `melhor`,
// `novidades` e `conferindo` são de dados; `pendentes` é da fila. Cortar
// pelo comentário teria levado tudo isso junto. Foi cortado chave a
// chave, e o que não é de tela ficou onde estava.
//
// AS FATIAS SÃO ORGANIZAÇÃO, NÃO FRONTEIRA
// Em Zustand `get()` devolve o store INTEIRO, então `mostrarToast` daqui
// é chamado 32 vezes pela parte de estante e pela de sincronização, e
// continua funcionando. Vale dizer em voz alta: separar em arquivos
// torna o código navegável, não desacoplado. Quem procurar independência
// real entre as fatias não vai encontrar, e forçá-la custaria mais do
// que paga.
//
// `toastTimer` mora aqui porque só estas duas ações mexem nele.

import * as socialService from "../services/socialService";
import { escrever, ler } from "../lib/armazenamento";
import { idiomaDoNavegador } from "../lib/i18n";
import { estaArquivada } from "../lib/arquivo";

let toastTimer = null;

// ---------- os modos de ver a estante ----------
// Eram quatro. O quadro (Kanban) saiu: pesado de olhar e pouco útil no
// dia a dia — as colunas repetiam o que as abas de status já diziam, e
// ele era o único modo que precisava desligar essas abas para não se
// contradizer (a regra inteira sumiu junto, no `ciclarView`).
//
// Como o Feed, o que saiu foi o CAMINHO: `Kanban.jsx` e o CSS dele
// continuam no repositório, sem porta nenhuma. Religar é devolver
// "kanban" nesta lista, o passo no ciclo e o ramo do Estante.jsx.
//
// ---------- e por que isto é saneado, e não lido cru ----------
// `estante:view` é gravado no localStorage. Quem estava no quadro na
// última visita tem "kanban" guardado na máquina, e esse valor
// sobrevive à atualização do app.
//
// Lido cru, ele voltaria como modo atual: o `Estante.jsx` não teria
// ramo para ele e cairia na lista (por acaso, não por decisão), mas a
// barra mostraria um botão de alternar VAZIO — `icone["kanban"]` e
// `proximo["kanban"]` não existem mais. A pessoa veria um botão sem
// rótulo e sem ícone, e nada explicando.
//
// É a mesma lição que a saída do Feed deixou: tirar a tela não basta,
// é preciso cuidar de quem já estava nela.
// `saneiaView` é pura e exportada de propósito: ela roda UMA vez, na
// criação do store, e um teste que quisesse exercitá-la pela loja
// precisaria remontar o módulo com o localStorage dublado. Pura, ela é
// testada direto — que é o mesmo motivo do `haMaisAoLado` em media.js.
export const VIEWS = ["lista", "grade", "compacto"];
export const VIEW_PADRAO = "lista";
export const saneiaView = (v) => (VIEWS.includes(v) ? v : VIEW_PADRAO);
const viewGuardado = () => saneiaView(ler("estante:view"));

// ---------- O que NÃO sobrevive a uma troca de tela ----------
// Cinco ações mudam a `secao` — `setSecao`, `abrirPerfil`,
// `fecharPerfil`, `irParaSocial` e `abrirChat` — e cada uma limpava um
// conjunto diferente. Só a primeira zerava o `confirmarId`, e NENHUMA
// zerava a seleção múltipla.
//
// O sintoma: marcar cinco obras, ir ao Perfil, voltar, e a barra de
// seleção ainda estar lá, com uma seleção que a pessoa já esqueceu que
// fez — e um "Arquivar" a um toque de distância. O mesmo valia para o
// "Confirmar?" da exclusão em três das cinco portas.
//
// Vira constante e não uma função porque o `set` de cada porta precisa
// acrescentar as chaves DELA (a seção de destino, a aba, a conversa).
// Espalhar isto primeiro e o específico depois deixa cada ação com uma
// linha só e sem escolha a fazer.
//
// `chatAberto` ficou de fora de propósito: sair para o Perfil e voltar
// para o Social com a conversa ainda aberta é o que se espera de uma
// conversa. Quem a fecha é o `setAbaSocial`, que é outra pergunta.
const AO_TROCAR_DE_TELA = {
  amigoAberto: null,
  amigoPerfilAberto: null,
  confirmarId: null,
  selecionadas: [],
};

export const criarUiSlice = (set, get) => ({
  aba: ler("estante:tab") || "todos",

  busca: "",

  filtroTipo: ler("estante:filtro-tipo") || "",

  ordem: ler("estante:sort") || "recent",

  // O modo guardado é SANEADO, e não lido cru. Ver `VIEWS` no topo.
  viewMode: viewGuardado(),

  // ---------- a coluna da esquerda recolhida ----------
  // Só o PC tem rail, e nem todo mundo quer 200px dele o tempo todo —
  // recolhido ele vira uma tira de ícones e devolve 136px ao conteúdo.
  //
  // Recolher NÃO é esconder: a navegação continua na tela, porque
  // escondê-la de vez deixaria o PC sem caminho nenhum à vista, que é
  // exatamente o defeito que o rail existe para consertar.
  //
  // Lido como texto porque o localStorage só guarda texto: `"1"` é
  // recolhido, qualquer outra coisa (inclusive a ausência) é aberto —
  // ou seja, quem nunca tocou no botão vê o rail inteiro.
  railRecolhido: ler("estante:rail-recolhido") === "1",

  formAberto: null, // null | obra (editar) | {} (nova)

  // ---------- o Feed está desligado ----------
  // "feed" era a porta de entrada. Saiu POR ORA, por segurança: a linha
  // do tempo mostra a atividade de qualquer perfil `publico` (ver
  // supabase/feed-publico.sql), e `publico` virou o padrão — ou seja,
  // ela alcançava gente que nunca escolheu aparecer para estranhos.
  //
  // O que saiu foi só o CAMINHO até ela: o `FeedCard` e tudo em volta
  // continuam no repositório, sem nenhuma porta na navegação. Religar é
  // devolver os botões e o ramo da HomePage — mas o que fecha o buraco
  // de verdade é a política do banco, não esta linha (o comentário no
  // topo de supabase/feed-publico.sql explica).
  //
  // A estante passa a ser a entrada. "social" e "perfil" seguem iguais.
  secao: "lib",

  abaSocial: "amigos", // amigos (gente + conversas) | trilha

  amigoAberto: null, // { id, nome } — estante de amigo aberta

  amigoPerfilAberto: null, // { id, nome } — perfil de amigo aberto

  chatAberto: null, // { tipo: "amigo"|"grupo", id, nome }

  recomendando: null, // obra escolhida para recomendar a um amigo

  historicoObra: null, // obra com o histórico aberto

  // { evento, frase, onPublicar } — o post de "começou"/"terminou" que
  // está esperando uma legenda. Ver `publicarComLegenda` no estanteSlice.
  legendaAberto: null,

  // O compositor de um post LIVRE (tipo `postou`), sem obra por trás —
  // ver `criarPost` no socialSlice. Só liga/desliga; sem `info` porque,
  // ao contrário da legenda, não nasce de um evento que já aconteceu.
  novoPostAberto: false,

  // O post que está sendo REPOSTADO com citação — mesma forma de
  // `comentandoEm` (uma fotografia do post pinado, calculada pelo
  // FeedCard no instante do toque). `null` = fechado.
  repostarAberto: null,

  rankingAberto: false,

  // ---------- a paleta de comandos ----------
  // Só o PC a abre, e quem decide isso é o `useAtalhoPaleta` — não este
  // campo. A loja é a mesma nos dois aparelhos de propósito: uma bandeira
  // que existe só em metade das telas é uma bandeira que um dia fica
  // ligada na outra metade sem ninguém entender por quê.
  paletaAberta: false,

  selecionadas: [], // ids marcados no modo de seleção múltipla

  mostrarArquivadas: false,

  statsAberto: false,

  wrappedAberto: false,

  roletaAberta: false,

  recoveryAberto: false, // definir nova senha (link do email)

  guiaAberto: !ler("estante:guia-v1"), // abre sozinho na 1ª visita

  // "pt" ou "en". Quem nunca trocou o seletor pega o que o navegador
  // fala (ver `idiomaDoNavegador`); quem já trocou, o app lembra.
  idioma: ler("estante:idioma") || idiomaDoNavegador(),

  pastaAberta: null, // nome da coleção aberta

  tagsAtivas: [], // filtro por tags (combinadas)

  modoTag: ler("estante:modo-tag") || "e", // "e" ou "ou"

  notaMin: 0, // nota mínima

  // --- social ---
  confirmarId: null, // obra aguardando "Confirmar?"

  toast: null, // { msg, desfazer }

  setAba: (aba) => {
    escrever("estante:tab", aba);
    set({ aba, confirmarId: null });
  },

  setBusca: (busca) => set({ busca }),

  setFiltroTipo: (filtroTipo) => {
    escrever("estante:filtro-tipo", filtroTipo);
    set({ filtroTipo });
  },

  setOrdem: (ordem) => {
    escrever("estante:sort", ordem);
    set({ ordem });
  },

  abrirForm: (obra) => set({ formAberto: obra || {} }),

  fecharForm: () => set({ formAberto: null }),
  // O perfil de amigo e a estante de amigo são desenhados POR CIMA da
  // seção, então trocar só a seção não bastava: com o perfil de alguém
  // aberto, tocar em "Perfil" continuava mostrando o perfil da pessoa —
  // parecia que você tinha entrado no perfil dela.
  abrirPerfil: () => set({ ...AO_TROCAR_DE_TELA, secao: "perfil" }),

  fecharPerfil: () => set({ ...AO_TROCAR_DE_TELA, secao: "lib" }),

  setSecao: (secao) => set({ ...AO_TROCAR_DE_TELA, secao }),
  // trocar de aba pelo menu começa do zero: sem conversa escolhida, a
  // aba "Conversas" abre mostrando a lista (no celular ela é a tela toda)
  setAbaSocial: (abaSocial) =>
    set({ abaSocial, amigoAberto: null, amigoPerfilAberto: null, chatAberto: null }),

  irParaSocial: (abaSocial) =>
    set({
      ...AO_TROCAR_DE_TELA,
      secao: "social",
      abaSocial,
      chatAberto: null,
    }),

  abrirEstanteAmigo: (id, nome) => {
    socialService.registrarVisita(id);
    set({ amigoAberto: { id, nome }, amigoPerfilAberto: null, confirmarId: null });
  },

  fecharEstanteAmigo: () => set({ amigoAberto: null }),

  abrirPerfilAmigo: (id, nome) => {
    socialService.registrarVisita(id);
    set({ amigoPerfilAberto: { id, nome }, amigoAberto: null, confirmarId: null });
  },

  fecharPerfilAmigo: () => set({ amigoPerfilAberto: null }),

  // ---------- abrir o perfil de quem escreveu, a partir do feed ----------
  // Uma ação só, e não a tela escolhendo entre `abrirPerfil` e
  // `abrirPerfilAmigo`: o post é seu ou de outra pessoa, e deixar essa
  // decisão no desenho é dar a ele a chance de decidir errado — mesmo
  // motivo do `alternarColecao` e do `alternarSeguir`.
  //
  // Fecha os comentários junto porque a tela de comentários é desenhada
  // POR CIMA de tudo (App.jsx): sem isso, tocar no nome de dentro dela
  // abriria o perfil embaixo, e a pessoa continuaria vendo a conversa.
  abrirPerfilDoPost: (userId, nome, souEu) => {
    set({ comentandoEm: null });
    if (souEu) get().abrirPerfil();
    else if (userId) get().abrirPerfilAmigo(userId, nome);
  },
  // O chat deixou de ser um modal por cima de tudo: agora é a aba
  // "Amigos" do social, com a lista de gente ao lado. Por isso abrir uma
  // conversa de qualquer lugar (perfil, grupos) leva para lá em vez de
  // cobrir a tela.
  abrirChat: (tipo, id, nome) =>
    set({
      ...AO_TROCAR_DE_TELA,
      secao: "social",
      abaSocial: "amigos",
      chatAberto: { tipo, id, nome },
      naoLidas: get().naoLidas.filter((x) => x !== id), // abriu: deixa de ser não lida
    }),

  fecharChat: () => set({ chatAberto: null }),

  abrirStats: () => set({ statsAberto: true }),

  fecharStats: () => set({ statsAberto: false }),

  abrirWrapped: () => set({ wrappedAberto: true }),

  fecharWrapped: () => set({ wrappedAberto: false }),

  abrirRoleta: () => set({ roletaAberta: true }),

  fecharRoleta: () => set({ roletaAberta: false }),

  alternarRail: () => {
    const railRecolhido = !get().railRecolhido;
    escrever("estante:rail-recolhido", railRecolhido ? "1" : "0");
    set({ railRecolhido });
  },

  abrirGuia: () => set({ guiaAberto: true }),

  fecharGuia: () => set({ guiaAberto: false }),

  trocarIdioma: (idioma) => {
    escrever("estante:idioma", idioma);
    set({ idioma });
  },

  abrirRecovery: () => set({ recoveryAberto: true }),

  fecharRecovery: () => set({ recoveryAberto: false }),

  abrirPasta: (serie) => set({ pastaAberta: serie, confirmarId: null }),

  fecharPasta: () => set({ pastaAberta: null }),

  alternarTag: (tag) => {
    const atuais = get().tagsAtivas;
    set({ tagsAtivas: atuais.includes(tag) ? atuais.filter((t) => t !== tag) : [...atuais, tag] });
  },

  setModoTag: (modoTag) => {
    escrever("estante:modo-tag", modoTag);
    set({ modoTag });
  },

  setNotaMin: (notaMin) => set({ notaMin: Number(notaMin) || 0 }),

  limparFiltros: () => set({ tagsAtivas: [], notaMin: 0, busca: "", filtroTipo: "" }),

  // Carrega amizades, nomes e grupos de uma vez.
  // ---------- o Quadro saiu ----------
  // Eram quatro modos; agora são três. O quadro (Kanban) foi tirado por
  // decisão de produto — ver o comentário de `VIEWS`, acima.
  //
  // O que saiu junto foi a regra de "entrar no Quadro larga o filtro de
  // status": as colunas do quadro ERAM os status, então a aba de status
  // e as colunas diziam a mesma coisa, e escolher "Em pausa" deixava
  // três das quatro colunas vazias. Sem quadro, não há mais essa
  // disputa — as abas valem em todos os modos que sobraram, e a `aba`
  // não é mais mexida aqui.
  ciclarView: () => {
    const ciclo = { lista: "grade", grade: "compacto", compacto: "lista" };
    get().setView(ciclo[get().viewMode] || VIEW_PADRAO);
  },

  // ---------- ir DIRETO a um modo ----------
  // O botão da barra cicla, porque é um botão só. A paleta escolhe: "Ver
  // em grade" não pode significar "avance um passo" — de compacto ela
  // acabaria na lista, e o comando teria mentido no rótulo.
  //
  // Passa pelo mesmo `saneiaView` da leitura do localStorage: o valor
  // chega de uma lista de comandos hoje, e de sabe-se lá onde amanhã.
  setView: (v) => {
    const viewMode = saneiaView(v);
    escrever("estante:view", viewMode);
    set({ viewMode });
  },

  // ---------- levar até uma obra ----------
  // A paleta acha a obra na estante INTEIRA, mas a tela mostra o que os
  // filtros deixam passar — então achar não basta: sem limpar o caminho,
  // o Enter levaria a uma estante vazia com a busca preenchida, que é
  // pior que não ter ido.
  //
  // São quatro portas que escondem, e todas precisam abrir:
  //
  //  - a `secao`: a obra pode ter sido procurada de dentro do Social;
  //  - a `pastaAberta`: uma coleção aberta mostra só o que é dela;
  //  - aba, tipo, tags e nota mínima: os filtros de sempre;
  //  - `mostrarArquivadas`, que é a mais traiçoeira — ela não SOMA as
  //    arquivadas à lista, ela troca a lista pelas arquivadas (ver
  //    `filtrarObras`). Ligada, esconde toda obra viva; desligada,
  //    esconde toda obra arquivada. Por isso ela acompanha a obra
  //    procurada em vez de ficar num valor fixo.
  //
  // A busca fica com o nome da obra, e não é enfeite: é o que explica na
  // tela por que a estante ficou com um cartão só, e é o que a pessoa
  // apaga para voltar ao normal.
  irParaObra: (obra) => {
    if (!obra) return;
    get().limparFiltros();
    get().setAba("todos");
    get().setBusca(obra.name || "");
    set({
      ...AO_TROCAR_DE_TELA,
      secao: "lib",
      pastaAberta: null,
      mostrarArquivadas: estaArquivada(obra),
      paletaAberta: false,
    });
  },

  abrirPaleta: () => set({ paletaAberta: true }),

  fecharPaleta: () => set({ paletaAberta: false }),

  // `acao` é um segundo botão, opcional e diferente do "Desfazer": um
  // rótulo próprio ({ label, onClick }) para avisos que oferecem uma
  // ação sem ser "voltar atrás" — hoje só o convite para adicionar
  // legenda ao post de começar/terminar (ver `publicarComLegenda`).
  mostrarToast: (msg, desfazer = null, ms = desfazer ? 5000 : 3200, acao = null) => {
    clearTimeout(toastTimer);
    set({ toast: { msg, desfazer, acao } });
    toastTimer = setTimeout(() => set({ toast: null }), ms);
  },

  fecharToast: () => {
    clearTimeout(toastTimer);
    set({ toast: null });
  },

  // --- sincronização offline ---
  // Toda escrita passa por aqui: se não houver internet (ou se a obra
  // ainda nem existe no banco), a operação entra na fila.
  recomendar: (obra) => {
    const { amizades } = get();
    if (!amizades.some((a) => a.status === "aceita")) {
      get().mostrarToast("Adicione um amigo primeiro para recomendar obras.");
      return;
    }
    set({ recomendando: obra });
  },

  fecharRecomendar: () => set({ recomendando: null }),

  abrirHistorico: (obra) => set({ historicoObra: obra }),

  fecharHistorico: () => set({ historicoObra: null }),

  abrirLegenda: (info) => set({ legendaAberto: info }),

  fecharLegenda: () => set({ legendaAberto: null }),

  abrirNovoPost: () => set({ novoPostAberto: true }),

  fecharNovoPost: () => set({ novoPostAberto: false }),

  abrirRepostar: (info) => set({ repostarAberto: info }),

  fecharRepostar: () => set({ repostarAberto: null }),

  abrirRanking: () => set({ rankingAberto: true }),

  fecharRanking: () => set({ rankingAberto: false }),

  alternarArquivadas: () => set({ mostrarArquivadas: !get().mostrarArquivadas }),

  // --- seleção múltipla ---
  alternarSelecao: (id) => {
    const atuais = get().selecionadas;
    set({ selecionadas: atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id] });
  },

  limparSelecao: () => set({ selecionadas: [] }),

  // Entra no modo de seleção pelo botão da barra (no celular também dá
  // para começar segurando um card).
  selecionarPrimeira: () => {
    const { selecionadas, obras } = get();
    if (selecionadas.length) {
      set({ selecionadas: [] });
      return;
    } // já ativo: cancela
    if (obras.length) set({ selecionadas: [obras[0].id] });
  },
});
