import { useEffect } from "react";
import { useStore } from "../store/useStore";
import { ehPublica, escreverRota, lerRota, normalizar } from "../lib/rota";

// ---------- O endereço e o botão Voltar ----------
// Antes disto, seção, aba social e todas as camadas por cima viviam só na
// loja. Três consequências, e a primeira é a que dói:
//
// - No PWA instalado no Android, o Voltar do sistema fechava o APP em vez
//   de fechar o modal. A pessoa perdia o que estava fazendo por apertar o
//   botão que o aparelho inteiro ensinou a apertar.
// - Recarregar sempre caía na estante, mesmo vindo do Perfil.
// - Não havia link para "a trilha" ou "as estatísticas".
//
// Este hook é a única ponte entre a loja e o `history`. Ele é montado uma
// vez, no `App.jsx`.

// ---------- a tabela das camadas ----------
// `aberto` lê a loja; `fechar` desfaz; `abrir` só existe para quem
// consegue voltar de uma URL FRIA — quem depende de uma obra, de um post
// ou de um amigo escolhido não consegue, porque esse dado não está no
// endereço. Abrir `?modal=historico` num aparelho novo mostraria o
// histórico de nada.
//
// Para essas, `abrir: null` não é esquecimento: é a metade que funciona.
// Elas empilham ao abrir e o Voltar as fecha — que é o defeito que este
// item existe para consertar. O que elas não fazem é ressuscitar de um
// link colado.
//
// A ORDEM É A DE QUEM ESTÁ POR CIMA. Os modais do `App.jsx` são
// desenhados por cima da `HomePage`, e a estante/perfil de amigo moram
// DENTRO dela — então, se por algum caminho os dois estiverem abertos, é
// o modal que a pessoa está vendo, e é ele que o Voltar tem de fechar.
//
// `recoveryAberto` ficou de fora de propósito: ele não é uma tela que se
// visita, é a consequência de abrir o link de recuperação que chegou por
// e-mail. Um `?modal=recovery` colado não teria o token, e o modal
// apareceria pedindo senha nova sem poder gravá-la.
const CAMADAS = {
  // Primeira da lista porque é a que fica POR CIMA: ela abre sobre a
  // seção "Em alta", e o único caminho que a faz conviver com outra
  // camada é o "Abrir na minha estante" — que troca de seção e, por isso
  // mesmo, já a fecha pelo `AO_TROCAR_DE_TELA` (ver `uiSlice.js`).
  //
  // `abrir: null` pelo motivo da tabela: `?modal=ficha` numa aba nova
  // não sabe de QUAL obra é a ficha.
  ficha: {
    aberto: (s) => Boolean(s.fichaAberta),
    abrir: null,
    fechar: (a) => a.fecharFicha(),
  },
  stats: {
    aberto: (s) => s.statsAberto,
    abrir: (a) => a.abrirStats(),
    fechar: (a) => a.fecharStats(),
  },
  roleta: {
    aberto: (s) => s.roletaAberta,
    abrir: (a) => a.abrirRoleta(),
    fechar: (a) => a.fecharRoleta(),
  },
  guia: { aberto: (s) => s.guiaAberto, abrir: (a) => a.abrirGuia(), fechar: (a) => a.fecharGuia() },
  // `ranking` saiu desta tabela em 30/09, junto com o nome em `MODAIS`:
  // deixou de ser camada e virou aba social, que é outro eixo da rota
  // (`abaSocial`). O `?modal=ranking` antigo é traduzido no `lerRota`.
  // O formulário sabe abrir vazio, mas não é a mesma coisa: `?modal=form`
  // recarregado depois de EDITAR uma obra abriria uma obra nova em
  // branco, com cara de ser a que estava aberta.
  form: { aberto: (s) => Boolean(s.formAberto), abrir: null, fechar: (a) => a.fecharForm() },
  // O passo de nota e resenha ao terminar uma obra: depende de QUAL obra,
  // então, como o histórico, não volta de um link colado.
  conclusao: {
    aberto: (s) => Boolean(s.conclusaoObra),
    abrir: null,
    fechar: (a) => a.fecharConclusao(),
  },
  historico: {
    aberto: (s) => Boolean(s.historicoObra),
    abrir: null,
    fechar: (a) => a.fecharHistorico(),
  },
  recomendar: {
    aberto: (s) => Boolean(s.recomendando),
    abrir: null,
    fechar: (a) => a.fecharRecomendar(),
  },
  legenda: {
    aberto: (s) => Boolean(s.legendaAberto),
    abrir: null,
    fechar: (a) => a.fecharLegenda(),
  },
  // ---------- `post` e `repostar` saíram desta tabela ----------
  // As duas telas deixaram de ter porta quando o feed passou a carregar
  // só leitura (ver `TIPOS_DO_FEED` no lib/feed.js). Saíram daqui junto
  // com os nomes em `MODAIS` (lib/rota.js): uma entrada aqui sem o nome
  // lá seria uma camada que a URL nunca escreve, e o nome lá sem a
  // entrada aqui seria um endereço que esta camada não sabe fechar.
  comentarios: {
    aberto: (s) => Boolean(s.comentandoEm),
    abrir: null,
    fechar: (a) => a.fecharComentarios(),
  },
  amigo: {
    aberto: (s) => Boolean(s.amigoAberto),
    abrir: null,
    fechar: (a) => a.fecharEstanteAmigo(),
  },
  "amigo-perfil": {
    aberto: (s) => Boolean(s.amigoPerfilAberto),
    abrir: null,
    fechar: (a) => a.fecharPerfilAmigo(),
  },
  // Volta de uma URL fria com o ano mais novo disponível: a URL não
  // carrega o ano, e "o último" é o que quem colou o link quase sempre
  // quer. Ver `abrirRetrospectiva` no uiSlice.
  retrospectiva: {
    aberto: (s) => Boolean(s.retrospectivaAberta),
    abrir: (a) => a.abrirRetrospectiva(),
    fechar: (a) => a.fecharRetrospectiva(),
  },
};

const NOMES = Object.keys(CAMADAS);

// A rota que um estado da loja descreve. Passa pelo `normalizar` do
// lib/rota.js para que a comparação seja com a MESMA régua que a URL usa.
//
// ---------- a subtela de Configurações não é uma camada da tabela ----------
// `painelConfig` poderia ter entrado em `CAMADAS`, com `abrir`/`fechar`
// próprios. Não entrou porque a tabela descreve o que está POR CIMA da
// seção, e o painel está DENTRO dela: um modal aberto sobre o painel
// (o de importar, o de cortar a foto) é a camada, e o painel continua lá
// embaixo — os dois convivem no mesmo endereço, e uma tabela que só
// escolhe um nome não representa isso. Então ele é um eixo próprio da
// rota, como a aba social, e o `normalizar` já o apaga fora do Perfil.
export function rotaDoEstado(estado) {
  const modal = NOMES.find((nome) => CAMADAS[nome].aberto(estado)) || null;
  return normalizar({
    secao: estado.secao,
    abaSocial: estado.abaSocial,
    modal,
    config: estado.painelConfig,
  });
}

const igual = (a, b) =>
  a.secao === b.secao &&
  a.abaSocial === b.abaSocial &&
  a.modal === b.modal &&
  a.config === b.config;

// ---------- o que quebra o laço loja → URL → loja ----------
// Aplicar o que veio do `popstate` mexe na loja, e o assinante da loja
// escreve a URL: sem nada no meio, cada Voltar empilharia uma entrada
// nova, o histórico cresceria em vez de encolher e o botão nunca sairia
// do lugar.
//
// Quem corta o ciclo é ESTA variável, e não uma flag de origem: `aplicar`
// termina gravando aqui a rota que a loja ficou tendo, e o assinante só
// escreve quando o que ele vê é DIFERENTE dela. O que veio do histórico
// nunca é diferente do histórico, então nunca volta para lá.
//
// (A primeira versão tinha também uma flag `aplicandoDoHistorico`, ligada
// enquanto o `aplicar` rodava. Ela saiu porque a escrita passou a ser
// adiada para uma microtarefa — ver `agendar` — e, quando essa
// microtarefa chega, o `aplicar` já terminou e já gravou a `ultima`. A
// flag deixou de ter um caso em que muda o resultado: mutar o código para
// removê-la não derrubava teste nenhum, que é a definição de guarda
// morta.)
//
// Ela serve de tabela para o resto também: a loja avisa a cada `set` —
// uma tecla na busca, um toast, a sincronização — e nada disso é rota.
let ultima = null;

// ---------- a aba do Perfil, que fica FORA da rota ----------
// Perfil e Configurações são a mesma seção, e a aba não entra no
// endereço (ver `abaPerfil` no uiSlice). Só que ela muda o que "o painel
// fechou" quer dizer: fechar o painel DENTRO de Configurações (o "←" da
// tela) é um passo atrás, e trocar para a aba Perfil com um painel
// aberto é um passo à FRENTE — a pessoa foi para outro lugar.
//
// Sem saber a aba, o assinante tratava as duas como passo atrás e
// chamava `history.back()`. Com dois painéis abertos em sequência, a
// entrada anterior era a do outro painel, e o `aplicar` o reabria —
// levando a aba junto: o toque em "Perfil" ia e voltava (relato do dono).
// A aba é guardada ao lado da `ultima`, e não dentro da rota, porque a
// rota é o que se ESCREVE no endereço, e a aba não vai para lá.
let ultimaAba = null;
const abaDaTela = (estado) => (estado.secao === "perfil" ? estado.abaPerfil : null);

// ---------- quantas entradas nós empilhamos até aqui ----------
// Fechar uma camada chama `history.back()`, e isso só é seguro se a
// entrada anterior for NOSSA. Uma marca booleana não bastaria: quem
// RECARREGA a página com `?modal=stats` aberto herda o estado gravado na
// entrada, a marca continuaria lá, e o Voltar sairia do app — trocando um
// defeito por outro pior.
//
// Um contador resolve porque ele é zerado na montagem: depois de
// recarregar, a profundidade é 0 ("não empilhei nada nesta visita"), e
// fechar o modal empilha em vez de voltar. Uma entrada a mais nesse caso
// raro é barato perto de jogar a pessoa para fora do app.
const MARCA = "estanty:rota";
const profundidade = () => Number(history.state?.[MARCA]) || 0;
const marca = (n) => ({ ...history.state, [MARCA]: n });

const enderecoCom = (rota) =>
  `${location.pathname}${escreverRota(rota, location.search)}${location.hash}`;

// ---------- um gesto, uma entrada no histórico ----------
// A loja avisa a cada `set`, e um gesto só da pessoa costuma dar vários:
// `abrirPerfilDoPost` fecha os comentários num `set` e troca de seção no
// seguinte. Decidindo aviso a aviso, o primeiro leria "só fechou o modal"
// e chamaria `history.back()`, o segundo empilharia o perfil — e o
// `popstate` do back, que chega depois, desfaria o perfil que a pessoa
// acabou de pedir.
//
// Juntando os avisos do mesmo instante numa microtarefa, o que se compara
// é o ANTES e o DEPOIS do gesto inteiro: um passo, uma entrada.
let agendado = false;
// A camada está ligada? O `ativo` do hook vira isto porque quem lê é a
// microtarefa, que pode chegar depois do desmonte.
let ligado = false;

function agendar() {
  if (agendado) return;
  agendado = true;
  queueMicrotask(() => {
    agendado = false;
    if (ligado) sincronizar();
  });
}

function sincronizar() {
  const estado = useStore.getState();
  const rota = rotaDoEstado(estado);
  const aba = abaDaTela(estado);
  // Trocar só a aba não escreve nada (o endereço é o mesmo), mas a aba
  // nova tem de ficar registrada para a próxima comparação.
  if (ultima && igual(rota, ultima)) {
    ultimaAba = aba;
    return;
  }

  const anterior = ultima;
  const abaAnterior = ultimaAba;
  ultima = rota;
  ultimaAba = aba;

  // Fechar uma camada VOLTA no histórico em vez de empilhar. É a outra
  // metade do Voltar do Android: abrir empilha, fechar desempilha, e o
  // histórico não cresce de um lado só — senão sair de onde se entrou com
  // um toque custaria dois.
  //
  // Só quando nada mais mudou junto: fechar o modal E trocar de seção no
  // mesmo gesto não é um passo atrás, é um passo à frente.
  //
  // Dois degraus contam como "fechou": o modal (a camada por cima) e a
  // subtela de Configurações (o painel dentro do Perfil). Um de cada vez
  // — fechar o modal com o painel ainda aberto volta UMA entrada, para o
  // painel; fechar o painel sem modal nenhum volta para o índice. Fechar
  // os dois no mesmo gesto (não há caminho para isso hoje) cairia no
  // `pushState`, que é o lado seguro: uma entrada a mais, e não um
  // `back()` a mais, que poderia sair do app.
  //
  // "Mesma tela" inclui a aba do Perfil: o painel que some porque a
  // pessoa trocou para a aba Perfil não fechou — ela saiu dele.
  const mesmaTela =
    anterior &&
    anterior.secao === rota.secao &&
    anterior.abaSocial === rota.abaSocial &&
    abaAnterior === aba;
  const soFechouModal =
    mesmaTela && anterior.modal && !rota.modal && anterior.config === rota.config;
  const soFechouPainel =
    mesmaTela && !anterior.modal && !rota.modal && anterior.config && !rota.config;
  if ((soFechouModal || soFechouPainel) && profundidade() > 0) {
    history.back();
    return;
  }

  history.pushState(marca(profundidade() + 1), "", enderecoCom(rota));
}

function aplicar(rota, { fechando = true } = {}) {
  const acoes = useStore.getState();
  const atual = rotaDoEstado(acoes);

  // Fecha antes de trocar de seção: a camada aberta é desenhada por cima,
  // e trocar a seção embaixo dela deixaria a pessoa vendo o mesmo modal
  // com outra tela por trás.
  if (fechando && atual.modal && atual.modal !== rota.modal) CAMADAS[atual.modal].fechar(acoes);
  if (atual.secao !== rota.secao) acoes.setSecao(rota.secao);
  // `setAbaSocial` fecha a conversa aberta (ver `uiSlice.js`), então ele
  // só pode ser chamado quando a aba é o que está na tela.
  if (rota.secao === "social" && atual.abaSocial !== rota.abaSocial)
    acoes.setAbaSocial(rota.abaSocial);
  // Depois do `setSecao`, que zera o painel pelo `AO_TROCAR_DE_TELA`:
  // voltar de outra seção para `?secao=perfil&config=conta` tem de
  // reabrir o painel, e na ordem inversa o `setSecao` o fecharia de
  // novo. Só dentro do perfil, pelo mesmo motivo da aba social — fora
  // dele a rota já traz `config: null`, e mexer no painel de uma aba que
  // não está na tela seria estado invisível.
  if (rota.secao === "perfil" && atual.config !== rota.config) acoes.setPainelConfig(rota.config);
  if (rota.modal && rota.modal !== atual.modal) CAMADAS[rota.modal].abrir?.(acoes);

  // A rota que a loja FICOU tendo, que nem sempre é a pedida: a camada
  // sem `abrir` não reabre, e é o estado real que precisa ser comparado
  // depois — ver `ultima`, acima. A aba vai junto (ver `ultimaAba`).
  const depois = useStore.getState();
  ultima = rotaDoEstado(depois);
  ultimaAba = abaDaTela(depois);
}

// ---------- `ativo` ----------
// A camada só vale quando o app de verdade está na tela. Na porta de
// entrada, `secao` e `guiaAberto` já valem alguma coisa na loja (o Guia
// nasce aberto na primeira visita), mas nada disso está desenhado — o
// `App.jsx` mostra só a `PortaDeEntrada`. Escrever `?modal=guia` ali
// seria descrever uma tela que não existe, e o Voltar tentaria fechar um
// modal que ninguém abriu.
export function useRota(ativo = true) {
  // Uma condição só para os três efeitos, e não a mesma linha escrita três
  // vezes: assim não existe a versão em que um deles fica ligado sozinho —
  // e é justamente o de escutar `popstate` que, ligado numa porta pública,
  // mexeria na loja de uma tela que a pessoa nem está vendo.
  const ligar = ativo && !ehPublica(location.search);

  // ---------- ao ligar, lê a URL — mas não fecha nada ----------
  // `fechando: false` porque na primeira visita o Guia nasce aberto
  // sozinho (ver `guiaAberto` no uiSlice). Se esta passagem tratasse "a
  // URL não pede modal nenhum" como "feche o que estiver aberto", ela
  // mataria a apresentação de boas-vindas antes de a pessoa vê-la.
  //
  // O `replaceState` que vem depois acerta o endereço com o que ficou na
  // tela — sem empilhar, porque esta é a primeira entrada da visita e não
  // há para onde voltar.
  useEffect(() => {
    if (!ligar) return undefined;
    ligado = true;
    aplicar(lerRota(location.search), { fechando: false });
    history.replaceState(marca(0), "", enderecoCom(ultima));
    // Sair da conta desliga a camada. A `ultima` NÃO é zerada aqui de
    // propósito: quem religa passa pelo `aplicar` logo acima, que a
    // reescreve antes de qualquer comparação — zerá-la também seria uma
    // linha que nenhum caminho consegue notar.
    return () => {
      ligado = false;
    };
  }, [ligar]);

  // ---------- loja → endereço ----------
  // ---------- e por que o `uiSlice.js` não foi tocado ----------
  // Cinco ações mudam a `secao` e mais de vinte abrem ou fecham camadas.
  // Pôr um `pushState` em cada uma seria espalhar o histórico por trinta
  // lugares, e a trigésima primeira — a que alguém escrever no mês que vem
  // — nasceria sem ele, em silêncio. Assinando a loja, o que entra no
  // histórico é o ESTADO, não a chamada: ação nova entra de graça.
  useEffect(() => {
    if (!ligar) return undefined;
    return useStore.subscribe(agendar);
  }, [ligar]);

  // ---------- endereço → loja ----------
  useEffect(() => {
    if (!ligar) return undefined;
    const aoVoltar = () => {
      const pedida = lerRota(location.search);
      aplicar(pedida);
      // Uma camada sem contexto não reabre no Avançar. Corrige só esta
      // entrada, preservando a profundidade e o restante do histórico.
      if (!igual(pedida, ultima)) history.replaceState(history.state, "", enderecoCom(ultima));
    };
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, [ligar]);
}
