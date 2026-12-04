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
import { anosDisponiveis } from "../lib/anosDaRetrospectiva";
import { escrever, ler } from "../lib/armazenamento";
import { ABAS } from "../lib/helpers";
import { estaArquivada } from "../lib/arquivo";
import { criteriosDaEstante, filtrarObras } from "../lib/filtros";
import { obrasDaPasta } from "../lib/pastas";
import { chaveDoContexto, ordemEstavel } from "../lib/ordem-estavel";
import { IDIOMA_PADRAO } from "../lib/i18n";
import { PAINEIS_CONFIG } from "../lib/rota";
import { alternarTagNaLista } from "../lib/tags";

let toastTimer = null;
// Para pausar o aviso sob o mouse: quando ele acaba e quanto faltava ao
// pausar. `null` = não está pausado. O `toastSeq` dá uma identidade a
// cada aviso, para a barra de tempo reiniciar quando um substitui outro.
let toastFim = 0;
let toastRestante = null;
let toastSeq = 0;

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

// ---------- a anotação no card: agora dá para tirar ----------
// Ela SEMPRE apareceu no card, desde que existe — e é por isso que o
// padrão aqui é LIGADO, e não desligado. Um interruptor novo que nasce
// desligado não é uma opção nova: é a remoção silenciosa do que a
// pessoa já tinha na tela, feita por quem atualizou o app e não por
// quem pediu. Quem quiser o card limpo desliga; quem não abrir estas
// Configurações nunca percebe que a chave existe, e é o certo.
//
// Guardado como "1"/"0" e lido por diferença de "0": qualquer coisa que
// não seja um desligamento explícito — chave ausente, lixo de uma
// versão futura, localStorage bloqueado devolvendo `null` — cai no
// ligado, que é o estado que preserva o conteúdo.
//
// Pura e exportada pelo mesmo motivo do `saneiaView` acima: roda uma
// vez, na criação do store, e exercitá-la pela loja pediria remontar o
// módulo com o localStorage dublado.
export const CHAVE_NOTAS_NO_CARD = "estante:notas-no-card";
export const saneiaNotasNoCard = (v) => v !== "0";
const notasNoCardGuardado = () => saneiaNotasNoCard(ler(CHAVE_NOTAS_NO_CARD));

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
  // Entra aqui pelo mesmo motivo do `confirmarId`: é uma pergunta sobre
  // ALGO que está na tela. Trocar de tela leva o alvo embora, e um modal
  // perguntando "por que você quer denunciar isto?" sobre conteúdo que
  // não está mais à vista é pergunta sem contexto.
  denunciaAberta: null,
  bloqueioAberto: null,
  // O modal de escrever depoimento é sobre o perfil que está na tela;
  // sair dele é sair do assunto.
  depoimentoAberto: null,
  // Mesmo caso, e com um caminho que acontece todo dia: a ficha da
  // descoberta tem um "Abrir na minha estante" que TROCA DE SEÇÃO. Sem
  // esta linha, a ficha da obra em alta continuaria aberta por cima da
  // estante, falando de uma lista que não está mais na tela.
  fichaAberta: null,
  // ---------- a subtela de Configurações não sobrevive à troca ----------
  // Quem sai do Perfil com "Privacidade" aberta e volta por outra porta
  // (`setSecao`, o rail, a barra de baixo) tem de chegar no ÍNDICE, e não
  // no painel que deixou para trás: o painel é um degrau abaixo do
  // índice, e voltar ao Perfil é voltar ao topo dele. O histórico do
  // navegador é quem sabe reabrir o painel — ver `aplicar` no useRota.js,
  // que chama `setPainelConfig` DEPOIS do `setSecao` no mesmo gesto.
  painelConfig: null,
};

export const criarUiSlice = (set, get) => ({
  // "Ao abrir o app": quem escolheu uma aba fixa (Configurações ›
  // Aparência) cai nela; o resto continua na última aba usada.
  aba: ler("estante:aba-inicial") || ler("estante:tab") || "todos",

  busca: "",

  filtroTipo: ler("estante:filtro-tipo") || "",

  ordem: ler("estante:sort") || "recent",

  // O modo guardado é SANEADO, e não lido cru. Ver `VIEWS` no topo.
  viewMode: viewGuardado(),

  // Liga/desliga a anotação no card da estante. Ver o cabeçalho lá em
  // cima para o porquê de nascer ligada.
  mostrarNotasNoCard: notasNoCardGuardado(),

  // ---------- a coluna da esquerda recolhida ----------
  // Só o PC tem rail, e nem todo mundo quer 200px dele o tempo todo —
  // recolhido ele vira uma tira de ícones e devolve 136px ao conteúdo.
  //
  // ---------- o rail não recolhe mais ----------
  // Havia um `railRecolhido` aqui, lido de `estante:rail-recolhido`. O
  // dono mandou tirar o botão que o alternava ("somente deixar normal"),
  // e o campo teve de ir junto: gravado como estava, quem tivesse
  // recolhido o rail uma vez ficaria preso na tira de ícones para
  // sempre, sem porta para voltar. A chave antiga fica no navegador de
  // quem a tem e ninguém mais a lê.

  formAberto: null, // null | obra (editar) | {} (nova)
  pastasAberto: false,

  // ---------- o Feed voltou, e o que o trouxe de volta foi o BANCO ----------
  // "feed" era a porta de entrada e saiu por segurança: a linha do tempo
  // mostrava a atividade de qualquer perfil `publico` (ver
  // supabase/feed-publico.sql), e `publico` virou o padrão — ou seja, ela
  // alcançava gente que nunca escolheu aparecer para estranhos.
  //
  // O comentário que ficou aqui dizia, com todas as letras, que tirar a
  // tela não fechava o buraco: "o que fecha de verdade é a política do
  // banco, não esta linha". Foi o que aconteceu — o
  // supabase/feed-desligado.sql derrubou a política "atividade publica e
  // publica", e `atividades` voltou ao que o atividades.sql + o
  // seguidores.sql definem: dono, amigos e seguidores, e nada além.
  //
  // Com o buraco fechado no lugar certo, a porta pôde voltar. E ela
  // voltou menor: o feed carrega só o que cada um viu ou está vendo —
  // sem post de texto livre e sem repost (ver `TIPOS_DO_FEED` no
  // lib/feed.js).
  //
  // A ENTRADA continua sendo a estante, e isso é de propósito: o feed
  // era a porta de entrada antes, e a estante é o que a pessoa vem
  // fazer aqui. "social", "alta" e "perfil" seguem iguais — "alta"
  // entrou como seção (e não como aba do social) porque é sobre o app
  // inteiro, e não sobre os seus amigos. O rótulo dela virou "For you";
  // o id continua "alta", porque id é endereço (ver `SECOES` no
  // lib/rota.js).
  secao: "lib",

  // Aba interna do perfil. Continua fora da gramática da URL: Perfil e
  // Configurações são a mesma seção, e esta chave só permite que um atalho
  // interno abra diretamente o conteúdo já existente.
  abaPerfil: "perfil",

  // ---------- qual subtela de Configurações está aberta ----------
  // `null` é o índice (a lista de categorias). Os outros valores são os
  // nomes de `PAINEIS_CONFIG` (lib/rota.js), porque a subtela ENTRA no
  // endereço (`?secao=perfil&config=privacidade`) — ao contrário da
  // `abaPerfil`, que fica fora dele. A diferença é o Voltar do Android:
  // abrir um painel empilha uma entrada, e o Voltar tem de fechar o
  // painel e cair no índice, não sair do Perfil. Sem estar na URL, o
  // `useRota.js` não teria como saber que existe um degrau ali.
  painelConfig: null,

  abaSocial: "amigos", // amigos (gente + conversas) | trilha

  amigoAberto: null, // { id, nome } — estante de amigo aberta

  amigoPerfilAberto: null, // { id, nome } — perfil de amigo aberto

  chatAberto: null, // { tipo: "amigo"|"grupo", id, nome }

  recomendando: null, // obra escolhida para recomendar a um amigo

  historicoObra: null, // obra com o histórico aberto

  citacaoObra: null, // obra com o cartão de citação aberto

  // { evento, frase, onPublicar } — o post de "começou"/"terminou" que
  // está esperando uma legenda. Ver `publicarComLegenda` no estanteSlice.
  legendaAberto: null,

  // O compositor de um post LIVRE (tipo `postou`), sem obra por trás —
  // ver `criarPost` no socialSlice. Só liga/desliga; sem `info` porque,
  // ao contrário da legenda, não nasce de um evento que já aconteceu.
  //
  // ---------- hoje ninguém liga este interruptor ----------
  // O feed voltou carregando só leitura, e `postou` ficou de fora
  // (`TIPOS_DO_FEED`, no lib/feed.js). Com isso saíram as duas portas: o
  // botão "No que você está pensando?" do FeedCard e o `?modal=post` da
  // URL. O campo, a ação e o `NovoPostModal.jsx` continuam aqui — é o
  // mesmo tratamento que o Feed inteiro recebeu quando FOI desligado, e
  // pelo mesmo motivo: religar tem de ser devolver linhas, não
  // reescrever uma tela. Vale igual para `repostarAberto`, logo abaixo.
  novoPostAberto: false,

  // O post que está sendo REPOSTADO com citação — mesma forma de
  // `comentandoEm` (uma fotografia do post pinado, calculada pelo
  // FeedCard no instante do toque). `null` = fechado.
  repostarAberto: null,

  // ---------- o alvo que está sendo denunciado ----------
  // `null` = fechado; aberto é `{ tipo, alvoId, titulo }`, uma fotografia
  // tirada pela tela no instante do toque — mesma forma de
  // `repostarAberto`.
  //
  // Mora na loja, e não em estado local de cada tela, porque são TRÊS
  // superfícies chamando o mesmo modal (perfil do amigo, estante do
  // amigo e conversa). Com estado local seriam três cópias do modal no
  // pedaço de cada uma; assim é um `lazy()` só, baixado por quem
  // realmente for denunciar alguma coisa.
  //
  // O `titulo` é só para a tela dizer o que está sendo denunciado. Quem
  // grava o contexto é o BANCO, lendo do alvo — nada do que vai para a
  // tabela vem daqui.
  denunciaAberta: null,

  // `{ id, nome }` de quem está prestes a ser bloqueado, ou null.
  //
  // Bloquear é a única ação do social que desfaz coisa — a amizade e o
  // seguir vão junto, e não voltam ao desbloquear. Uma ação assim não
  // sai de um toque só num menu: o alvo entra aqui e a confirmação
  // enumera o que vai acontecer, antes.
  bloqueioAberto: null,

  selecionadas: [], // ids marcados no modo de seleção múltipla

  mostrarArquivadas: false,

  statsAberto: false,

  ordemModulosAberta: false,

  // Etapa 9: { id, nome, ancora } de quem o mini-perfil está mostrando.
  // A âncora é o nó do avatar que o abriu — a `Camada` precisa dele para
  // nascer colada no controle, e não no meio da tela.
  miniPerfil: null,

  roletaAberta: false,

  recoveryAberto: false, // definir nova senha (link do email)

  guiaAberto: !ler("estante:guia-v1"), // abre sozinho na 1ª visita

  // ---------- o idioma não sai mais do navegador nem do que ficou salvo ----------
  // Ele lia `estante:idioma` e, na falta, o idioma do navegador. As duas
  // portas entregavam a mesma coisa: a navegação em inglês e o app
  // inteiro em português. O motivo completo está no cabeçalho de
  // lib/i18n.js, junto da lista do que falta para religar.
  //
  // O valor salvo é ignorado de propósito, e não apagado: quem escolheu
  // inglês um dia volta ao português junto com todo mundo (não há mais
  // botão para desfazer a escolha), e o dia em que a tradução fechar a
  // preferência dessa pessoa ainda estará lá.
  //
  // O campo continua existindo porque as três barras leem ele para
  // chamar `traduzir()` — em português a função devolve o próprio texto,
  // então nada muda na tela.
  idioma: IDIOMA_PADRAO,

  pastaAberta: null, // nome da coleção aberta

  tagsAtivas: [], // filtro por tags (combinadas)

  modoTag: ler("estante:modo-tag") || "e", // "e" ou "ou"

  notaMin: 0, // nota mínima

  // --- social ---
  confirmarId: null, // obra aguardando "Confirmar?"

  toast: null, // { msg, desfazer }

  // Uma versão nova do app já baixou e está esperando. Fica na loja, e
  // não só no toast, porque o toast some quando outro aviso o substitui
  // — e a versão nova continua lá esperando depois disso.
  atualizacaoPronta: false,

  // ---------- avisar, e NÃO recarregar sozinho ----------
  // Recarregar por baixo de quem está no meio de uma resenha ou de uma
  // mensagem perde o texto. Quem decide a hora é quem está digitando.
  avisarAtualizacao: () => {
    if (get().atualizacaoPronta) return;
    set({ atualizacaoPronta: true });
    get().mostrarToast("Nova versão disponível", null, null, {
      label: "Recarregar",
      onClick: () => window.location.reload(),
    });
  },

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

  abrirForm: (obra) =>
    set({ formAberto: obra || (get().pastaAberta ? { serie: get().pastaAberta } : {}) }),
  abrirPastas: () => set({ pastasAberto: true }),
  fecharPastas: () => set({ pastasAberto: false }),

  // ---------- a ficha da obra do catálogo ----------
  // A ficha é de MÍDIA (a linha compartilhada), e não de obra: ela abre
  // sobre um item das listas de descoberta, que podem falar de obras que
  // não estão na sua estante. Guarda o item inteiro, e não só o id, para
  // a ficha desenhar título e capa NA HORA e completar o resto quando a
  // consulta responder — ver `FichaMidia.jsx`.
  //
  // Mora na loja como todas as outras camadas, e não num `useState` da
  // tela, por causa do Voltar: `useRota.js` só sabe fechar o que ele
  // enxerga na loja, e no Android o Voltar de um modal que ele não vê
  // fecha o APP.
  abrirFicha: (midia) => set({ fichaAberta: midia || null }),

  fecharFicha: () => set({ fichaAberta: null }),

  // ---------- a busca no CATÁLOGO ----------
  // Irmã da `busca`, e o par delas é a distinção que a descoberta veio
  // fazer: `busca` procura nas SUAS obras, esta procura nas que você
  // ainda não tem. Duas perguntas, dois campos — misturá-las num só
  // faria a lupa da estante às vezes trazer o mundo inteiro.
  //
  // Mora na loja, e não na tela, por duas razões: o atalho "Buscar no
  // catálogo" da busca da estante precisa SEMEAR o termo de outra seção,
  // e sair para a ficha (ou para a estante, ao adicionar) e voltar não
  // pode perder o que estava digitado.
  buscaCatalogo: "",

  // O tipo de obra procurado. Não é gravado no aparelho de propósito, ao
  // contrário do `filtroTipo` da estante: aquele é uma preferência de
  // como você vê a SUA estante, este é sobre a busca da vez.
  tipoCatalogo: "manga",

  setBuscaCatalogo: (buscaCatalogo) => set({ buscaCatalogo }),

  setTipoCatalogo: (tipoCatalogo) => set({ tipoCatalogo }),

  // ---------- levar um termo da estante para o catálogo ----------
  // O caminho de quem procurou na estante e não achou: o texto já
  // digitado vai junto, porque redigitar o que está na tela é o tipo de
  // trabalho que um atalho existe para poupar.
  //
  // Troca de seção, então espalha o `AO_TROCAR_DE_TELA` como as outras
  // portas — inclusive fechando a ficha, que fala de uma lista que a
  // pessoa está deixando para trás.
  irParaCatalogo: (termo, tipo) =>
    set({
      ...AO_TROCAR_DE_TELA,
      secao: "alta",
      buscaCatalogo: String(termo || "").trim(),
      ...(tipo ? { tipoCatalogo: tipo } : {}),
    }),

  // ---------- "vá para esta obra", vindo de fora da estante ----------
  // A tira de descoberta precisava de um destino para "Abrir na minha
  // estante", e o app não tem página de obra: abrir a FICHA dela é o que
  // "ir para uma obra" significa aqui — é o mesmo destino que a paleta de
  // comandos usa quando se escolhe uma obra pelo nome (ver
  // `PaletaComandos.jsx`).
  //
  // A aba vai junto por causa do que fica ATRÁS do modal: uma obra recém
  // adicionada nasce na Fila (`comecar`), e quem estava na aba "Lendo" fecharia a
  // ficha numa estante onde a obra não aparece — parecendo que ela não foi
  // salva. Trocar a aba deixa a obra à vista quando o modal sai.
  //
  // Seção e ficha saem no MESMO `set`, com o `AO_TROCAR_DE_TELA` que toda
  // porta de troca de tela espalha: chegar de outra seção com uma seleção
  // múltipla ou um "Confirmar?" pendente é o defeito que aquela constante
  // existe para fechar. (O histórico não se importa com a contagem de
  // `set`: o hook da rota junta os avisos do mesmo instante numa
  // microtarefa — ver `useRota.js`.)
  irParaObra: (obra) => {
    if (!obra) return;
    // `setAba` grava a escolha no aparelho — é a aba em que a pessoa fica.
    // Status desconhecido (ou obra sem status) deixa a aba como estava, em
    // vez de mandar para "todos" e desfazer um filtro que ninguém pediu.
    if (ABAS.some((a) => a.id === obra.status)) get().setAba(obra.status);
    // Chegar a uma obra é uma navegação explícita: nenhum recorte antigo
    // pode escondê-la quando a ficha fechar. Só muda a visão do arquivo,
    // nunca as tags da obra. A consulta do catálogo e o modo de exibição
    // continuam como estavam para a pessoa poder retomar a descoberta.
    escrever("estante:filtro-tipo", "");
    set({
      ...AO_TROCAR_DE_TELA,
      secao: "lib",
      formAberto: obra,
      busca: "",
      filtroTipo: "",
      tagsAtivas: [],
      notaMin: 0,
      pastaAberta: null,
      mostrarArquivadas: estaArquivada(obra),
    });
  },

  fecharForm: () => set({ formAberto: null }),
  // O perfil de amigo e a estante de amigo são desenhados POR CIMA da
  // seção, então trocar só a seção não bastava: com o perfil de alguém
  // aberto, tocar em "Perfil" continuava mostrando o perfil da pessoa —
  // parecia que você tinha entrado no perfil dela.
  // O `painelConfig` volta a `null` pelo `AO_TROCAR_DE_TELA`: abrir o
  // Perfil é chegar na aba "Perfil", e a aba Configurações, quando for
  // aberta em seguida, começa pelo índice.
  abrirPerfil: () => set({ ...AO_TROCAR_DE_TELA, secao: "perfil", abaPerfil: "perfil" }),

  // Trocar de aba zera a subtela: ir de Configurações para Perfil e
  // voltar tem de cair no índice, senão a pessoa reencontra um painel
  // que já esqueceu ter aberto — mesma objeção da seleção múltipla que
  // sobrevivia à troca de tela.
  setAbaPerfil: (abaPerfil) =>
    set({ abaPerfil: abaPerfil === "config" ? "config" : "perfil", painelConfig: null }),

  // ---------- abrir uma subtela de Configurações ----------
  // Normaliza como o `setAbaPerfil`: valor desconhecido vira o índice, e
  // não uma tela em branco — o valor pode vir de um link colado.
  //
  // Um painel só existe DENTRO da aba Configurações, então abrir um
  // leva a aba junto: `?secao=perfil&config=conta` num aparelho novo
  // tem de mostrar o painel, e não a aba Perfil com um painel invisível
  // registrado na loja. Fechar (`null`) deixa a aba onde está, que é o
  // índice.
  setPainelConfig: (p) =>
    set(
      PAINEIS_CONFIG.includes(p) ? { painelConfig: p, abaPerfil: "config" } : { painelConfig: null }
    ),

  // ---------- abrir Configurações JÁ no controle ----------
  // Os atalhos ✎ do próprio Perfil ("Trocar" em Destaques, Obra da vez…)
  // levam ao painel E ao campo. O campo fica na loja até a
  // ConfiguracoesTab pousar nele e limpá-lo — ver `irAoCampo` lá.
  abrirConfigEm: (painel, campo = null) =>
    set(
      PAINEIS_CONFIG.includes(painel)
        ? { painelConfig: painel, abaPerfil: "config", campoConfig: campo }
        : {}
    ),
  campoConfig: null,
  limparCampoConfig: () => set({ campoConfig: null }),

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
  // O `rascunho` é opcional e vem do botão de cutucar da Trilha: a
  // conversa abre com a mensagem já escrita, para a pessoa só revisar e
  // mandar. Quem abre o chat de qualquer outro lugar não passa nada, e
  // a caixa nasce vazia como sempre.
  abrirChat: (tipo, id, nome, rascunho = "") => {
    set({
      ...AO_TROCAR_DE_TELA,
      secao: "social",
      abaSocial: "amigos",
      chatAberto: { tipo, id, nome, rascunho },
      naoLidas: get().naoLidas.filter((x) => x !== id), // abriu: deixa de ser não lida
    });
    // E no servidor também: sem isto, o pontinho volta na próxima
    // abertura do app, e continua aceso no outro aparelho. Falha em
    // silêncio de propósito — marcar leitura é consequência de abrir a
    // conversa, e não pode impedir a pessoa de ler.
    get().marcarLidaNoServidor(tipo, id);
  },

  fecharChat: () => set({ chatAberto: null }),

  abrirStats: () => set({ statsAberto: true }),

  fecharStats: () => set({ statsAberto: false }),

  // ---------- a retrospectiva do ano (Etapa 11) ----------
  // Guarda o ANO, e não um booleano: em dezembro e janeiro há dois anos
  // abertos ao mesmo tempo. Sem argumento (a URL `?modal=retrospectiva`
  // numa aba fria) abre o mais novo dos disponíveis.
  retrospectivaAberta: null,

  abrirRetrospectiva: (ano = null) =>
    set({ retrospectivaAberta: ano || anosDisponiveis()[0] || new Date().getFullYear() - 1 }),

  fecharRetrospectiva: () => set({ retrospectivaAberta: null }),

  // Etapa 8: arrumar a ordem e a visibilidade dos blocos do perfil.
  abrirOrdemModulos: () => set({ ordemModulosAberta: true }),

  fecharOrdemModulos: () => set({ ordemModulosAberta: false }),

  // ---------- o mini-perfil do avatar (Etapa 9) ----------
  // Guardar o NÓ do avatar na loja é o que permite o popover do PC
  // nascer ancorado nele. O nó sai da loja junto com o cartão, no
  // `fecharMiniPerfil` — segurar uma referência a um elemento que saiu
  // da árvore é vazamento, e num feed que rola isso acontece rápido.
  abrirMiniPerfil: (id, nome, ancora = null) => {
    if (id) set({ miniPerfil: { id, nome, ancora } });
  },

  fecharMiniPerfil: () => set({ miniPerfil: null }),

  abrirRoleta: () => set({ roletaAberta: true }),

  fecharRoleta: () => set({ roletaAberta: false }),

  abrirGuia: () => set({ guiaAberto: true }),

  fecharGuia: () => set({ guiaAberto: false }),

  // Sem porta na interface hoje — o botão 🌐 saiu do Masthead enquanto a
  // tradução não fecha. Fica pelo mesmo motivo do Feed e do Quadro: o que
  // saiu foi o CAMINHO, e religar é devolver o botão que chama isto.
  trocarIdioma: (idioma) => {
    escrever("estante:idioma", idioma);
    set({ idioma });
  },

  abrirRecovery: () => set({ recoveryAberto: true }),

  fecharRecovery: () => set({ recoveryAberto: false }),

  abrirPasta: (serie) => set({ pastaAberta: serie, confirmarId: null }),

  fecharPasta: () => set({ pastaAberta: null }),

  // "Drama" e "drama" são um filtro só (ver lib/tags.js): o chip do card
  // desliga o que o painel ligou, mesmo com a grafia diferente.
  alternarTag: (tag) => set({ tagsAtivas: alternarTagNaLista(get().tagsAtivas, tag) }),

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
  // ---------- trocar de modo por NOME ----------
  // O botão da barra cicla, e por muito tempo ciclar era o único jeito de
  // trocar — então a gravação morava dentro dele. A paleta de comandos
  // ("Ver em grade") precisa ir direto a um modo, e o caminho barato
  // seria ela chamar `escrever` + `set` por conta própria: duas mãos
  // gravando a mesma chave, e a segunda esquecendo o `saneia` no dia em
  // que alguém acrescentar um modo.
  //
  // Então quem grava é este, e o ciclo passou a ser um cliente dele.
  setView: (v) => {
    const viewMode = saneiaView(v);
    escrever("estante:view", viewMode);
    set({ viewMode });
  },

  // Grava e aplica a chave da anotação no card. Um só caminho, pelo
  // motivo do `setView` logo acima: quem alterna não escolhe a forma
  // guardada, e "1"/"0" fica num lugar só.
  setMostrarNotasNoCard: (v) => {
    const mostrarNotasNoCard = !!v;
    escrever(CHAVE_NOTAS_NO_CARD, mostrarNotasNoCard ? "1" : "0");
    set({ mostrarNotasNoCard });
  },

  // ---------- e o ciclo perdeu o botão dele ----------
  // A barra da estante tinha UM botão que avançava lista → grade →
  // compacto → lista, e ele virou um `Segmentado` com as três opções à
  // vista (o porquê está no `Toolbar.jsx`). Então hoje nada na interface
  // chama isto.
  //
  // Fica, e não é esquecimento: é a única definição da ORDEM dos modos,
  // e o `quadro-saiu.test.js` a usa para provar que o Quadro removido não
  // voltou a aparecer no meio do ciclo. Apagá-la levaria o teste junto, e
  // com ele a prova. Um atalho de teclado que alterne modos — que é o
  // uso natural de um ciclo — cai aqui pronto.
  ciclarView: () => {
    const ciclo = { lista: "grade", grade: "compacto", compacto: "lista" };
    get().setView(ciclo[get().viewMode] || VIEW_PADRAO);
  },

  // `acao` é um segundo botão, opcional e diferente do "Desfazer": um
  // rótulo próprio ({ label, onClick }) para avisos que oferecem uma
  // ação sem ser "voltar atrás" — hoje só o convite para adicionar
  // legenda ao post de começar/terminar (ver `publicarComLegenda`).
  //
  // `ms: null` deixa o aviso na tela até alguém agir. Existe por um caso
  // só, e ele justifica: o aviso de versão nova não pode sumir sozinho.
  // Um recado que aparece por três segundos enquanto a pessoa digita uma
  // resenha é um recado que não foi dado.
  mostrarToast: (msg, desfazer = null, ms = desfazer ? 5000 : 3200, acao = null) => {
    clearTimeout(toastTimer);
    toastRestante = null;
    set({ toast: { msg, desfazer, acao, ms, id: ++toastSeq } });
    if (ms !== null) {
      toastFim = Date.now() + ms;
      toastTimer = setTimeout(() => set({ toast: null }), ms);
    }
  },

  // Mouse ou foco em cima do aviso com ação: o relógio para, e a barra
  // de tempo (CSS) para junto. Ao sair, ele segue do ponto em que parou.
  pausarToast: () => {
    if (!get().toast || get().toast.ms == null || toastRestante !== null) return;
    clearTimeout(toastTimer);
    toastRestante = Math.max(0, toastFim - Date.now());
  },

  retomarToast: () => {
    if (toastRestante === null) return;
    const restante = toastRestante;
    toastRestante = null;
    toastFim = Date.now() + restante;
    toastTimer = setTimeout(() => set({ toast: null }), restante);
  },

  fecharToast: () => {
    clearTimeout(toastTimer);
    toastRestante = null;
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
  // O passo de nota e resenha ao terminar uma obra (ConclusaoModal).
  conclusaoObra: null,
  abrirConclusao: (obra) => set({ conclusaoObra: obra }),
  fecharConclusao: () => set({ conclusaoObra: null }),

  fecharHistorico: () => set({ historicoObra: null }),

  // O cartão de citação (CitacaoModal): um trecho da obra como imagem.
  abrirCitacao: (obra) => set({ citacaoObra: obra }),
  fecharCitacao: () => set({ citacaoObra: null }),

  abrirLegenda: (info) => set({ legendaAberto: info }),

  fecharLegenda: () => set({ legendaAberto: null }),

  abrirNovoPost: () => set({ novoPostAberto: true }),

  fecharNovoPost: () => set({ novoPostAberto: false }),

  abrirRepostar: (info) => set({ repostarAberto: info }),

  fecharRepostar: () => set({ repostarAberto: null }),

  abrirDenuncia: (alvo) => set({ denunciaAberta: alvo }),

  fecharDenuncia: () => set({ denunciaAberta: null }),

  // ---------- escrever um depoimento (Etapa 10) ----------
  // `{ donoId, nome, existente }`: o perfil em que se escreve, o nome de
  // quem é dono dele (para o título do modal) e, na edição, a linha que
  // já existe. O modal grava; quem redesenha a lista é o
  // `DepoimentosCard`, avisado pelo contador abaixo.
  abrirDepoimento: (alvo) => set({ depoimentoAberto: alvo }),

  fecharDepoimento: () => set({ depoimentoAberto: null }),

  // ---------- por que um contador, e não a lista na loja ----------
  // Os depoimentos são de UM perfil por vez e vivem no cartão que os
  // desenha (como as listas do PerfilAmigo). O modal mora fora dessa
  // árvore (App.jsx), então precisa de um jeito de dizer "gravei" sem
  // carregar a lista inteira para a loja. Um número que só cresce é
  // isso: o cartão o tem como dependência do efeito e relê.
  depoimentosVersao: 0,
  // Quantos depoimentos esperam a SUA aprovação: a bolinha do Perfil
  // na navegação (ver hooks/useDepoimentosPendentes.js).
  depoimentosPendentes: 0,

  marcarDepoimentosMudaram: () => set({ depoimentosVersao: get().depoimentosVersao + 1 }),

  abrirBloqueio: (quem) => set({ bloqueioAberto: quem }),

  fecharBloqueio: () => set({ bloqueioAberto: null }),

  // O ranking deixou de ser modal e virou a aba "ranking" do Social
  // (30/09). A ação ficou, com o nome de sempre, porque é a porta de quem
  // chama de fora — o "Ver ranking" do cartão de amigos no Perfil — e
  // quem a chama só quer chegar no ranking, não saber onde ele mora.
  abrirRanking: () => get().irParaSocial("ranking"),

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
    const estado = get();
    const { selecionadas, obras, pastaAberta, mostrarArquivadas } = estado;
    if (selecionadas.length) {
      set({ selecionadas: [] });
      return;
    } // já ativo: cancela
    // O menu do celular e o painel lateral escolhem na mesma lista da tela.
    const criterios = criteriosDaEstante(estado);
    const visiveis = pastaAberta
      ? obrasDaPasta(obras, pastaAberta, mostrarArquivadas)
      : ordemEstavel(filtrarObras(obras, criterios), chaveDoContexto(criterios));
    if (visiveis.length) set({ selecionadas: [visiveis[0].id] });
  },
});
