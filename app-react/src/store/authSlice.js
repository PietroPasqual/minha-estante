// ---------- Fatia: sessão ----------
// Quem está logado, o perfil dessa pessoa, e a saída.
//
// É a menor das cinco fatias e a que mais toca as outras — de propósito.
// `setUser` limpa estante, social, fila e telas de uma vez, e isso É a
// regra: trocou de conta, nada de antes fica na tela. Espalhar a limpeza
// em "cada fatia limpa a sua" quebraria em cinco arquivos uma decisão
// que é uma só, e bastaria esquecer de uma para a estante de quem saiu
// aparecer na conta de quem entrou.
//
// `sairComSeguranca` chama `sincronizar`, que fica na parte de
// sincronização. Funciona porque `get()` devolve o store inteiro — ver
// o cabeçalho de uiSlice.js.

import { estaOffline, filaConta, filaTamanho, filaLimpar } from "../lib/fila";
import { logout } from "../services/authService";
import { mensagemDeAuth } from "../lib/erroAuth";
import { guardaDeConta } from "../lib/conta";

export const criarAuthSlice = (set, get) => ({
  // --- sessão ---
  user: null,
  versaoDaSessao: 0,

  perfil: null,

  // As molduras que o painel cedeu a esta conta (`molduras-cedidas.sql`).
  // Fora do `perfil` de propósito: várias telas trocam o perfil inteiro
  // pelo que o banco devolve ao salvar, e a cortesia sumiria na primeira
  // gravação.
  moldurasCedidas: [],

  // Um fluxo só para toda porta de saída. O menu da conta e a aba de
  // Configurações chamam esta ação, então fila offline, limpeza, erro e
  // trava contra clique repetido não podem divergir entre os dois lugares.
  saindo: false,
  sairDaConta: async () => {
    if (get().saindo) return false;
    set({ saindo: true });
    try {
      if (!(await get().sairComSeguranca())) return false;
      await logout();
      return true;
    } catch (erro) {
      get().mostrarToast(mensagemDeAuth(erro, "Não foi possível sair da conta."));
      return false;
    } finally {
      set({ saindo: false });
    }
  },

  // Sair com segurança: envia o que estiver na fila antes, para as
  // alterações feitas offline não irem parar na próxima conta (nem se
  // perderem). Se não der para enviar, avisa e deixa a escolha.
  sairComSeguranca: async () => {
    const minha = guardaDeConta(get);
    get().gravarCapsPendentes({ apenasFila: true });
    // Outra aba pode ter gravado sem atualizar o contador desta tela.
    const pendentes = Math.max(get().pendentes, filaTamanho());
    set({ pendentes });
    if (pendentes > 0) {
      if (estaOffline()) {
        get().mostrarToast(
          `${pendentes} alteração(ões) ainda não enviada(s). Conecte-se antes de sair.`
        );
        return false;
      }
      await get().sincronizar();
      if (!minha()) return false;
      if (filaTamanho() > 0) {
        get().mostrarToast("Não consegui enviar tudo. Tente novamente em instantes.");
        return false;
      }
    }
    filaLimpar();
    return true;
  },

  // Trocar de conta (ou sair) precisa apagar tudo que era da conta
  // anterior: sem isto, a estante de quem estava logado continuava na
  // tela até a rede responder pela conta nova.
  //
  // O `set` abaixo zera chaves que hoje moram no uiSlice (`selecionadas`,
  // `pastaAberta`, `formAberto`…). Não é engano: as fatias compartilham
  // um estado plano só, então quem limpa limpa tudo de uma vez. Separar
  // isso em "cada fatia limpa a sua" espalharia por cinco arquivos uma
  // regra que é uma só — trocou de conta, nada de antes fica na tela.
  setUser: (user) => {
    const anterior = get().user;
    const mudou = anterior?.id !== user?.id;
    // O Auth já pode ter trocado de credencial. Guarda o debounce local
    // na fila antiga, sem iniciar requisições com a sessão que chegou.
    if (anterior && mudou) get().gravarCapsPendentes({ apenasFila: true });

    // ---------- a fila muda de dono ANTES de tudo ----------
    // Este é o único lugar do app onde a sessão troca, e por isso é aqui
    // que a fila passa a apontar para a gaveta da conta nova. Antes o
    // comentário lá em cima já dizia que `setUser` "limpa estante,
    // social, fila e telas de uma vez" — a fila era a única das quatro
    // que ele NÃO tocava, e o que sobrava dela era enviado pela conta
    // seguinte, com as credenciais dela.
    //
    // Trocar de gaveta não apaga nada: o que era de quem saiu continua
    // guardado na chave de quem saiu, esperando essa pessoa voltar.
    filaConta(user?.id || null);

    let limpar = {};
    if (anterior && mudou) {
      limpar = {
        obras: [],
        novidades: {},
        notasComunidade: {},
        leituras: [],
        streak: { atual: 0, hojeLido: false },
        melhor: 0,
        amizades: [],
        nomes: {},
        aparencias: {},
        grupos: [],
        membrosGrupo: {},
        atividade: {},
        visitas: 0,
        obrasAmigos: null,
        naoLidas: [],
        naoLidasQuantas: {},
        perfil: null,
        moldurasCedidas: [],
        saindo: false,
        abaPerfil: "perfil",
        selecionadas: [],
        confirmarId: null,
        pastaAberta: null,
        amigoAberto: null,
        amigoPerfilAberto: null,
        chatAberto: null,
        formAberto: null,
        pastasAberto: false,
        // Os modais também guardam fotografias de obras, posts e pessoas,
        // além de callbacks da conta anterior. Limpar só a estante não
        // retira essas cópias da tela. Os que têm estado local por conta
        // (estatísticas, roleta, ordem do perfil) fecham pelo mesmo motivo.
        historicoObra: null,
        citacaoObra: null,
        recomendando: null,
        legendaAberto: null,
        novoPostAberto: false,
        repostarAberto: null,
        denunciaAberta: null,
        bloqueioAberto: null,
        depoimentoAberto: null,
        miniPerfil: null,
        statsAberto: false,
        roletaAberta: false,
        ordemModulosAberta: false,
        retrospectivaAberta: null,
        fichaAberta: null,
        painelConfig: null,
        trocaSessaoPendente: null,
        escolhaFocoAberta: false,
        confirmarEncerrarSessao: false,
        // Guia, recuperação de senha e preferências do aparelho não são
        // rascunhos da conta. A sessão de leitura persistida tem sua
        // própria verificação de dono em SessaoLeituraGlobal.
        carregando: true,
        // O feed ficou de fora da primeira leva desta limpeza: sem
        // isto, o feed de quem saiu continuava na tela até
        // `quantosAmigos` (a dependência do efeito em FeedCard) mudar
        // de valor — e se a conta nova tiver o MESMO número de amigos
        // aceitos que a anterior (comum em conta nova, ambas com 0),
        // o efeito não refaz a busca, e o feed de outra pessoa fica
        // visível na sua conta indefinidamente.
        feed: null,
        feedCursor: null,
        feedFim: false,
        feedBuscando: false,
        feedCurtidas: {},
        feedReposts: {},
        feedComentariosContagem: {},
        feedComentarios: {},
        comentandoEm: null,
        seguindo: null,
        bloqueados: null,
        capasQuebradas: {},
        conferindo: null,
        preenchendoCapas: null,
        pararCapas: false,
        marcoNovo: null,
        toast: null,
        // Mesmo motivo do feed: `carregarColecoes` (colecoesSlice) só
        // busca de novo se `colecoes` estiver vazio OU a última busca
        // tiver mais de 30s — sem zerar aqui, quem trocasse de conta
        // dentro dessa janela via a lista de coleções publicadas de
        // quem saiu.
        colecoes: null,
        colecaoOcupada: new Set(),
      };
    }

    // ---------- a contagem é lida SEMPRE, e não só na troca ----------
    // O bloco acima só roda quando havia uma conta antes. No primeiro
    // login da sessão não há, e `pendentes` continuaria com o valor que
    // nasceu na criação do store — zero, porque ali ainda não existia
    // conta para ler gaveta nenhuma. Com zero, `sincronizar` desiste na
    // primeira linha e a fila de quem acabou de entrar não sobe.
    // Identidade e limpeza chegam juntas aos assinantes: ninguém observa
    // a conta nova com os modais antigos, nem aceita uma resposta antiga
    // entre a limpeza e o avanço da versão da sessão.
    set({
      ...limpar,
      user,
      pendentes: filaTamanho(),
      versaoDaSessao: get().versaoDaSessao + (mudou ? 1 : 0),
    });
  },

  setPerfil: (perfil) => set({ perfil }),
  setMoldurasCedidas: (ids) => set({ moldurasCedidas: Array.isArray(ids) ? ids : [] }),
});
