// ---------- Fatia: social ----------
// Amizades, grupos, nomes e o que cada amigo está lendo agora.
//
// AMIZADE É MÚTUA, e o app inteiro depende disso
// `amizades` guarda `de`/`para`/`status`, e só o par com status "aceita"
// libera chat, trilha e ranking. Não existe "seguir" unilateral aqui —
// se um dia existir, será tabela separada, não um status novo nesta.
//
// UMA LINHA POR AMIGO NO LOGIN
// A lista de amigos só precisa da última obra mexida. A estante completa
// de cada amigo é muito maior e agora fica para quando a Trilha for
// aberta. Assim, entrar no app não baixa um volume que cresce com todas
// as estantes de todas as amizades.
//
// O CACHE APARECE ANTES DA REDE
// `carregarSocial` mostra o que estava guardado e só depois busca. Sem
// isso, abrir a aba Social logo após o login dava uma tela vazia por um
// segundo. O `socialBuscadoEm` evita repetir a busca nesse intervalo.

import * as socialService from "../services/socialService";
import * as chatService from "../services/chatService";
import {
  paginaDoFeed,
  publicarAtividades,
  curtidasDaPagina,
  alternarCurtidaAtividade,
  comentariosContagemDaPagina,
  comentariosDe,
  comentar,
  repostsDaPagina,
  repostar as repostarNoServico,
  desfazerRepost as desfazerRepostNoServico,
  contagensDaPagina,
} from "../services/feedService";
import { cursorDe, temMais } from "../lib/feed";
import { ultimaDeCada } from "../lib/trilha";
import { lerCache, gravarCache } from "../lib/cache";
import { guardaDeConta } from "../lib/conta";

// ---------- o relógio é POR CONTA ----------
// Era um número só. Trocar de conta em menos de 30 segundos fazia a carga
// do social ser pulada para a conta NOVA — e o `setUser` acabara de zerar
// amizades, grupos e nomes. A pessoa entrava e ficava sem social nenhum
// até o relógio vencer, ou até algo forçar.
const JANELA_DE_CACHE = 30000;
let socialBuscadoEm = { conta: null, quando: 0 };
let socialEmVoo = null;
let obrasAmigosBuscadoEm = { conta: null, chave: null, quando: 0 };
let obrasAmigosEmVoo = null;

function idsDosAmigos(amizades, meuId) {
  return [
    ...new Set(
      (amizades || [])
        .filter((a) => a.status === "aceita")
        .map((a) => socialService.outroLado(a, meuId))
        .filter(Boolean)
    ),
  ].sort();
}

function chaveDosAmigos(amizades, meuId) {
  return idsDosAmigos(amizades, meuId).join("|");
}

export const criarSocialSlice = (set, get) => ({
  // --- social (vai para socialSlice) ---
  naoLidas: [], // ids de amigos com mensagem não lida

  atividade: {}, // user_id -> última obra mexida

  // Quem eu sigo, como Set: a pergunta é sempre "está aí?".
  // `null` = ainda não busquei, e a tela não deve desenhar o botão de
  // seguir antes de saber — senão ele pisca de "Seguir" para "Seguindo".
  seguindo: null,

  // --- feed ---
  // `null` é "ainda não busquei", `[]` é "busquei e não tem nada". A
  // tela precisa separar os dois: um feed vazio e um feed carregando
  // pedem textos diferentes.
  feed: null,
  feedCursor: null,
  feedFim: false, // acabou: não há mais página
  feedBuscando: false,
  feedCurtidas: {}, // atividade_id -> { n, eu }
  // atividade_id do ORIGINAL -> { n, eu } — não da linha de repost. Ver
  // o comentário de `repostsDaPagina` em feedService.js.
  feedReposts: {},
  feedComentariosContagem: {}, // atividade_id -> total (a contagem, sem os textos)
  feedComentarios: {}, // atividade_id -> [comentário...] (ausente = ainda não buscou)
  // O post pinado no ComentariosModal: uma FOTOGRAFIA do que o FeedCard
  // já tinha calculado (nome, avatar, frase…) no instante do toque —
  // não um id sozinho, porque o modal é montado por FORA do Feed (em
  // App.jsx, como todo modal) e não tem como recalcular `agruparFeed`
  // sem duplicar o que o FeedCard já fez.
  comentandoEm: null,
  obrasAmigos: null, // estantes dos amigos (null = ainda não carregadas)
  visitas: 0, // visualizações da sua estante
  amizades: [],
  nomes: {}, // user_id -> { nome, nick }
  grupos: [],
  membrosGrupo: {}, // grupo_id -> [user_id]
  marcarNaoLida: (id) => set({ naoLidas: [...new Set([...get().naoLidas, id])] }),

  // ---------- a não lida que sobrevive a fechar o app ----------
  // `naoLidas` era só memória, preenchida por um evento do Realtime que
  // chega AO VIVO. App fechado, outro aparelho, chat de grupo, canal
  // reconectando e troca de conta perdiam o aviso, cada um do seu jeito.
  //
  // Agora quem guarda é o banco. Isto roda na abertura e depois de cada
  // troca de conta, junto do resto do social.
  naoLidasQuantas: {}, // "amigo:<id>" | "grupo:<id>" -> quantas

  carregarNaoLidas: async () => {
    const minha = guardaDeConta(get);
    try {
      const linhas = await chatService.naoLidasDoServidor();
      // `null` é "este banco ainda não tem a função". Nesse caso o que
      // está na tela veio do Realtime, e apagá-lo seria perder o pouco
      // que se sabe — ver o comentário em `naoLidasDoServidor`.
      if (linhas === null || !minha()) return;

      const quantas = {};
      const ids = [];
      for (const l of linhas) {
        quantas[`${l.tipo}:${l.alvo_id}`] = l.quantas;
        // A lista antiga é só de amigos, e é dela que o pontinho da
        // aba vive hoje. O grupo entra pelo mapa novo.
        if (l.tipo === "amigo") ids.push(l.alvo_id);
      }
      // União, e não substituição: uma mensagem que chegou pelo Realtime
      // entre a consulta e agora está certa e não pode sumir.
      set({
        naoLidasQuantas: quantas,
        naoLidas: [...new Set([...get().naoLidas, ...ids])],
      });
    } catch (e) {
      /* o aviso do Realtime continua valendo; não há o que dizer aqui */
    }
  },

  marcarLidaNoServidor: async (tipo, alvoId) => {
    const chave = `${tipo}:${alvoId}`;
    // Some da tela na hora: a pessoa acabou de abrir a conversa, e
    // esperar o servidor para o pontinho apagar é a espera mais visível
    // que existe.
    if (get().naoLidasQuantas[chave]) {
      const restante = { ...get().naoLidasQuantas };
      delete restante[chave];
      set({ naoLidasQuantas: restante });
    }
    try {
      await chatService.marcarLidaNoServidor(tipo, alvoId);
    } catch {
      // A conversa já abriu e o aviso local já sumiu. Rede fora do ar
      // não pode virar uma rejeição solta no navegador; a próxima
      // abertura tenta gravar o marcador de novo.
    }
  },

  // ---------- estantes completas só quando a Trilha pedir ----------
  // O login usa `ultimaObraDeCada`: uma linha por amigo. Esta busca é a
  // cara, proporcional ao total de obras dos amigos, então tem cache por
  // conta + lista de amizades e compartilha chamadas simultâneas.
  carregarObrasAmigos: async (forcar = false) => {
    const { user, amizades, obrasAmigos } = get();
    if (!user) return [];

    const ids = idsDosAmigos(amizades, user.id);
    const chave = ids.join("|");
    const mesmaLista =
      obrasAmigosBuscadoEm.conta === user.id && obrasAmigosBuscadoEm.chave === chave;

    if (
      !forcar &&
      mesmaLista &&
      Array.isArray(obrasAmigos) &&
      Date.now() - obrasAmigosBuscadoEm.quando < JANELA_DE_CACHE
    ) {
      return obrasAmigos;
    }

    if (obrasAmigosEmVoo?.conta === user.id && obrasAmigosEmVoo?.chave === chave) {
      return obrasAmigosEmVoo.promessa;
    }

    if (!ids.length) {
      obrasAmigosBuscadoEm = { conta: user.id, chave, quando: Date.now() };
      set({ obrasAmigos: [] });
      return [];
    }

    // Mudou a lista de amigos: a contagem anterior ficou inválida. Em
    // uma atualização da mesma lista, mantém os cards enquanto renova.
    if (!mesmaLista) set({ obrasAmigos: null });

    const minha = guardaDeConta(get);
    const aindaVale = () => minha() && chaveDosAmigos(get().amizades, user.id) === chave;
    const promessa = Promise.resolve()
      .then(() => socialService.obrasDeVarios(ids))
      .then((obras) => {
        if (aindaVale()) {
          obrasAmigosBuscadoEm = { conta: user.id, chave, quando: Date.now() };
          set({ obrasAmigos: obras });
        }
        return obras;
      })
      .catch(() => {
        if (aindaVale()) set({ obrasAmigos: [] });
        return [];
      })
      .finally(() => {
        if (obrasAmigosEmVoo?.promessa === promessa) obrasAmigosEmVoo = null;
      });

    obrasAmigosEmVoo = { conta: user.id, chave, promessa };
    return promessa;
  },

  carregarSocial: async (forcar = false) => {
    const { user } = get();
    if (!user) return;
    // Quem chega durante a carga espera a mesma promessa. O relógio
    // sozinho evitava a consulta duplicada, mas devolvia cedo demais — a
    // Trilha podia concluir que não havia amigos antes da primeira carga.
    if (!forcar && socialEmVoo?.conta === user.id) return socialEmVoo.promessa;
    // evita repetir a busca quando a aba Social abre logo após o login
    if (
      !forcar &&
      socialBuscadoEm.conta === user.id &&
      Date.now() - socialBuscadoEm.quando < JANELA_DE_CACHE
    ) {
      return;
    }
    socialBuscadoEm = { conta: user.id, quando: Date.now() };
    // Ver lib/conta.js: são seis `set` depois de `await` aqui embaixo.
    const minha = guardaDeConta(get);
    // ---------- o cache só vale para a PRIMEIRA pintura ----------
    // Dados de antes aparecem na hora; a busca real vem logo atrás. Mas
    // numa releitura FORÇADA o cache é, por definição, mais velho do que
    // o que acabou de acontecer — quem força é justamente quem acabou de
    // gravar algo. Devolvê-lo à tela desfazia na cara da pessoa o aceite
    // que ela tinha acabado de dar, e o convite reaparecia.
    if (!forcar) {
      const salvo = lerCache("social", user.id);
      if (salvo) set(salvo);
    }

    const promessa = (async () => {
      try {
        // amizades e grupos não dependem um do outro: buscam juntos
        const [amizades, { grupos, membros }] = await Promise.all([
          socialService.listarAmizades(),
          socialService.listarGrupos(user.id),
        ]);
        const ids = [...new Set(amizades.map((a) => socialService.outroLado(a, user.id)))];
        const nomes = await socialService.nomesDe(ids);

        const social = { amizades, nomes, grupos, membrosGrupo: membros };
        gravarCache("social", user.id, social);
        // O social de quem saiu não pode aparecer na sessão de quem entrou.
        if (!minha()) return;
        const estantesJaPedidas = get().obrasAmigos !== null || obrasAmigosEmVoo?.conta === user.id;
        set(social);

        // complementos que não devem travar a tela
        const aceitos = idsDosAmigos(amizades, user.id);
        // A lista de amigos mostra só a última obra mexida: uma linha por
        // pessoa. Banco antigo sem o RPC cai para a busca completa, sem
        // quebrar a tela durante a implantação gradual.
        const ultimas = Promise.resolve(
          typeof socialService.ultimaObraDeCada === "function"
            ? socialService.ultimaObraDeCada(aceitos)
            : null
        );
        ultimas
          .then(async (obras) => {
            if (!minha()) return;
            if (obras === null) {
              const completas = await get().carregarObrasAmigos();
              if (minha()) set({ atividade: ultimaDeCada(completas) });
              return;
            }
            set({ atividade: ultimaDeCada(obras) });
          })
          .catch(() => minha() && set({ atividade: {} }));

        // Se a Trilha já foi usada nesta sessão, mantém sua contagem
        // atualizada. No login ela continua `null`, portanto não baixa as
        // estantes completas.
        if (estantesJaPedidas) get().carregarObrasAmigos();

        socialService
          .totalVisitas()
          .then((visitas) => minha() && set({ visitas }))
          .catch(() => {});
        // Quem eu sigo. Falha em silêncio para quem não rodou o
        // seguidores.sql: vira Set vazio, o botão diz "Seguir", e a
        // tentativa é que vai avisar — não a carga da tela inteira.
        socialService
          .quemEuSigo(user.id)
          .then((seguindo) => minha() && set({ seguindo }))
          .catch(() => minha() && set({ seguindo: new Set() }));
        // ---------- a lista de perfis públicos saiu daqui ----------
        // Ela baixava o `user_id` de TODOS os perfis com
        // `visibilidade = 'publico'` — sem limite, a cada abertura do
        // Social — para um feed que hoje não tem porta nenhuma no app (ver
        // `secao` no uiSlice.js e SECOES no lib/rota.js: "feed" não é
        // valor aceito nem pela URL).
        //
        // E ela já não valia nada nem para o feed: o feed-desligado.sql
        // derrubou a política "atividade publica e publica" justamente
        // porque `publico` tinha virado o padrão de todo mundo. Sem essa
        // política, pedir a atividade de um perfil público que você não
        // segue devolve ZERO linha — a lista viajava inteira para não
        // trazer nada.
        //
        // As não lidas continuam vindo do servidor junto do resto — é o
        // que faz o pontinho existir depois de o app ter ficado fechado.
        get().carregarNaoLidas();
      } catch (e) {
        get().mostrarToast("Não foi possível carregar o social.");
      }
    })();

    socialEmVoo = { conta: user.id, promessa };
    try {
      return await promessa;
    } finally {
      if (socialEmVoo?.promessa === promessa) socialEmVoo = null;
    }
  },

  // ---------- Responder a um convite de amizade ----------
  // `aceitar = true` aceita; `false` recusa (e serve também para cancelar
  // um convite que EU mandei, que no banco é a mesma linha apagada).
  //
  // A LISTA MUDA AQUI, e não na releitura que vem depois.
  //
  // O caminho antigo vivia na tela: gravava no banco e chamava
  // `carregarSocial(true)`, contando com a releitura para mostrar o
  // resultado. Duas coisas quebravam isso:
  //
  //  1. `carregarSocial` começa devolvendo o CACHE, que é o estado de
  //     ANTES do aceite. Se a releitura falhasse — rede caindo, que no
  //     celular é o normal —, o convite VOLTAVA para a tela. Aceito no
  //     banco e pendente na tela: o pior dos dois mundos, porque a
  //     pessoa clica de novo e aí sim recebe erro.
  //  2. Mesmo dando tudo certo, a amizade só aparecia depois de duas
  //     idas ao banco (a linha de amizades e os nomes), e no meio disso
  //     a tela ficava igual — parecia que o clique não pegou.
  //
  // Agora: grava, aplica a mudança na lista que já está em memória, e só
  // então pede a releitura — que virou conferência, não a única fonte.
  //
  // Devolve `true`/`false` para a tela saber se dá para comemorar; o
  // aviso de erro sai daqui porque o motivo é daqui.
  responderAmizade: async (id, aceitar) => {
    try {
      if (aceitar) await socialService.aceitarAmizade(id);
      else await socialService.removerAmizade(id);
    } catch (e) {
      get().mostrarToast("Não foi possível concluir.");
      return false;
    }
    const antes = get().amizades || [];
    const amizades = aceitar
      ? antes.map((a) => (a.id === id ? { ...a, status: "aceita" } : a))
      : antes.filter((a) => a.id !== id);
    set({ amizades });

    // ---------- o cache também precisa saber ----------
    // Mudar só a memória adiava o defeito em vez de matá-lo: o cache
    // continuava com o convite PENDENTE, e quem só grava o cache é uma
    // releitura BEM-SUCEDIDA. Então, se a releitura logo abaixo falhasse
    // (a rede caindo, que é o caso que motivou tudo isto), a tela ficava
    // certa nesta sessão e o convite ressuscitava na PRÓXIMA abertura do
    // app, quando `carregarSocial` pinta o cache antes de buscar.
    //
    // O `if (user)` não é decoração: esta função NÃO confere sessão no
    // começo (quem grava é o banco, e a RLS recusa sem sessão), então
    // aqui é o primeiro lugar que precisa do id — e `chave()` do cache
    // devolve `cache:social:undefined` se ele faltar, gravando num
    // balde que ninguém lê.
    const { user } = get();
    if (user) {
      const salvo = lerCache("social", user.id);
      if (salvo) gravarCache("social", user.id, { ...salvo, amizades });
    }

    get().carregarSocial(true);
    return true;
  },

  // ---------- Seguir ----------
  // Sem aceite e sem confirmação: é a diferença para a amizade, e um
  // "tem certeza?" para seguir alguém seria cerimônia sem risco.
  //
  // A tela vira ANTES da rede e desfaz se falhar, como o interruptor do
  // feed — um botão que espera a resposta parece travado no celular.
  alternarSeguir: async (quem) => {
    const { user, seguindo } = get();
    if (!user || !quem || quem === user.id) return;

    const atual = seguindo instanceof Set ? seguindo : new Set();
    const jaSeguia = atual.has(quem);
    const novo = new Set(atual);
    if (jaSeguia) novo.delete(quem);
    else novo.add(quem);
    set({ seguindo: novo });

    try {
      if (jaSeguia) await socialService.deixarDeSeguir(quem);
      else await socialService.seguir(quem);
      // O feed muda de conteúdo: recomeça do zero em vez de somar
      // páginas de uma lista de gente que já não é a mesma.
      get().carregarFeed(false);
    } catch (e) {
      set({ seguindo: atual });
      get().mostrarToast(
        jaSeguia ? "Não foi possível deixar de seguir." : "Não foi possível seguir."
      );
    }
  },

  // ---------- Uma página do feed ----------
  // `mais = true` continua de onde parou; `false` recomeça. Sem a
  // guarda do `feedBuscando`, rolar rápido dispararia a mesma página
  // duas vezes e ela apareceria duplicada.
  carregarFeed: async (mais = false) => {
    const { user, amizades, feedBuscando, feedFim, feedCursor } = get();
    if (!user || feedBuscando) return;
    if (mais && feedFim) return;

    const amigos = amizades
      .filter((a) => a.status === "aceita")
      .map((a) => socialService.outroLado(a, user.id));
    const sigo = get().seguindo instanceof Set ? [...get().seguindo] : [];
    // Você entra na lista: o feed sem a própria pessoa é uma tela que
    // não dá para conferir — não daria para ver o efeito de ligar um
    // tipo nas preferências sem pedir para um amigo olhar.
    //
    // Amigos e quem eu sigo, juntos e sem repetir. Quem está nos dois
    // aparece uma vez só; a RLS do banco decide o resto, e o `Set` aqui
    // é só para não mandar o mesmo id duas vezes na consulta.
    //
    // ---------- e por que os perfis públicos NÃO entram ----------
    // Entravam, enquanto a política "atividade publica e publica"
    // existia. O feed-desligado.sql a derrubou (a visibilidade `publico`
    // tinha virado o padrão de todo mundo, então ela alcançava quem
    // nunca escolheu aparecer para estranhos), e desde então esses ids
    // só faziam engordar a consulta: o banco devolve zero linha para
    // eles.
    //
    // Se o feed voltar E a leitura pública voltar junto, a plateia tem
    // de ser montada NO BANCO. Uma lista de ids no `.in()` viaja na
    // query string, e com todo perfil público lá dentro ela estoura o
    // limite de linha de requisição do PostgREST muito antes de o app
    // ter gente demais: são 37 bytes por id, ou seja ~220 ids no teto
    // de 8 kB que o Kong do Supabase usa por padrão. O feed pararia de
    // funcionar de vez — não devagar.
    const ids = [...new Set([user.id, ...amigos, ...sigo])];

    set({ feedBuscando: true });
    try {
      const eventos = await paginaDoFeed(ids, mais ? feedCursor : null, 20);
      const anteriores = mais && Array.isArray(get().feed) ? get().feed : [];
      set({
        feed: [...anteriores, ...eventos],
        // O cursor sai desta página, não do acumulado: o acumulado
        // termina no mesmo lugar, mas depender disso quebraria no dia em
        // que a lista passasse por qualquer filtro.
        feedCursor: cursorDe(eventos) || feedCursor,
        feedFim: !temMais(eventos, 20),
      });
    } catch (e) {
      set({ feed: Array.isArray(get().feed) ? get().feed : [], feedFim: true });
      // O silêncio original era para quem ainda não tinha rodado
      // atividades.sql — hoje isso já não existe em produção, e ficar
      // calado aqui só escondeu um erro real (o embed do `original` do
      // repost falhando por cache de schema desatualizado). O detalhe
      // do erro ajuda a apontar o motivo, como no criarPost.
      const detalhe = (e && (e.message || e.code)) || "";
      get().mostrarToast(`Não foi possível carregar o feed.${detalhe ? ` (${detalhe})` : ""}`);
    } finally {
      set({ feedBuscando: false });
    }
  },

  // ---------- Curtir e comentar: só em post de evento único ----------
  // Uma linha AGRUPADA ("adicionou 12 obras") não tem um `atividade_id`
  // sozinho para pendurar curtida ou comentário — é por isso que só o
  // FeedCard, ao montar, decide quais ids passar aqui (os de `linha.n
  // === 1`). Esta fatia não sabe de agrupamento; só de ids.

  // Uma leva só, como o resto do feed: buscar curtida por curtida
  // (`n` posts, `n` idas ao banco) é o mesmo erro que `publicarAtividades`
  // já evita do lado de escrever.
  carregarCurtidasDoFeed: async (atividadeIds) => {
    const { user } = get();
    if (!user || !atividadeIds || !atividadeIds.length) return;
    try {
      // Uma consulta quando o banco tem a função; as três de sempre
      // quando não tem. Ver supabase/contagens-do-feed.sql.
      const juntas = await contagensDaPagina(atividadeIds);
      const [curtidas, comentariosContagem, reposts] = juntas
        ? [juntas.curtidas, juntas.comentarios, juntas.reposts]
        : await Promise.all([
            curtidasDaPagina(atividadeIds, user.id),
            comentariosContagemDaPagina(atividadeIds),
            repostsDaPagina(atividadeIds, user.id),
          ]);
      set({
        feedCurtidas: { ...get().feedCurtidas, ...curtidas },
        feedComentariosContagem: {
          ...get().feedComentariosContagem,
          ...comentariosContagem,
        },
        feedReposts: { ...get().feedReposts, ...reposts },
      });
    } catch (e) {
      /* a tabela pode não existir ainda — o feed segue sem os números */
    }
  },

  // Mesmo desenho do `curtir` em EstanteAmigo.jsx: otimista, e volta
  // atrás se o banco recusar.
  curtirPost: async (atividadeId) => {
    const { user, feedCurtidas } = get();
    if (!user) return;
    const atual = feedCurtidas[atividadeId] || { n: 0, eu: false };
    set({
      feedCurtidas: {
        ...feedCurtidas,
        [atividadeId]: { n: atual.n + (atual.eu ? -1 : 1), eu: !atual.eu },
      },
    });
    try {
      await alternarCurtidaAtividade(atividadeId, atual.eu, user.id);
    } catch (e) {
      set({ feedCurtidas: { ...get().feedCurtidas, [atividadeId]: atual } });
      get().mostrarToast("Não foi possível curtir.");
    }
  },

  // ---------- Repostar ----------
  // `originalId` é sempre o id do post ORIGINAL, nunca o de uma linha de
  // repost — ver o comentário em `feedReposts` acima. Otimista como o
  // curtir, com o mesmo revert em caso de recusa.
  //
  // `legenda` vazia é o repost simples (um toque); com texto é o
  // "citar" — a mesma chamada serve para os dois, então o botão de um
  // toque e o RepostarModal usam esta ação sem se preocupar com qual é.
  repostar: async (originalId, legenda) => {
    const { user, feedReposts } = get();
    if (!user) return;
    const atual = feedReposts[originalId] || { n: 0, eu: false };
    if (atual.eu) return; // já repostado — o botão vira "Repostado", não republica
    set({
      feedReposts: {
        ...feedReposts,
        [originalId]: { n: atual.n + 1, eu: true },
      },
    });
    try {
      await repostarNoServico(originalId, legenda);
      // Um repost novo é uma linha nova no SEU feed — recomeça do zero
      // para ela aparecer, o mesmo gesto de `alternarSeguir`.
      get().carregarFeed(false);
    } catch (e) {
      set({ feedReposts: { ...get().feedReposts, [originalId]: atual } });
      get().mostrarToast("Não foi possível repostar.");
    }
  },

  desfazerRepost: async (originalId) => {
    const { user, feedReposts } = get();
    if (!user) return;
    const atual = feedReposts[originalId] || { n: 0, eu: false };
    if (!atual.eu) return;
    set({
      feedReposts: {
        ...feedReposts,
        [originalId]: { n: Math.max(0, atual.n - 1), eu: false },
      },
    });
    try {
      await desfazerRepostNoServico(originalId, user.id);
      get().carregarFeed(false);
    } catch (e) {
      set({ feedReposts: { ...get().feedReposts, [originalId]: atual } });
      get().mostrarToast("Não foi possível desfazer o repost.");
    }
  },

  // `info` chega pronto do FeedCard — ver o comentário em `comentandoEm`.
  // Os TEXTOS só são buscados na primeira vez que o post abre; abrir de
  // novo reaproveita o que já veio.
  abrirComentarios: (info) => {
    set({ comentandoEm: info });
    const { atividadeId } = info;
    if (get().feedComentarios[atividadeId]) return;
    comentariosDe(atividadeId)
      .then((lista) =>
        set({
          feedComentarios: { ...get().feedComentarios, [atividadeId]: lista },
        })
      )
      .catch(() => get().mostrarToast("Não foi possível carregar os comentários."));
  },

  fecharComentarios: () => set({ comentandoEm: null }),

  enviarComentario: async (atividadeId, texto) => {
    const limpo = (texto || "").trim();
    if (!limpo) return;
    try {
      const criado = await comentar(atividadeId, limpo);
      const atuais = get().feedComentarios[atividadeId] || [];
      set({
        feedComentarios: {
          ...get().feedComentarios,
          [atividadeId]: [...atuais, criado],
        },
        feedComentariosContagem: {
          ...get().feedComentariosContagem,
          [atividadeId]: (get().feedComentariosContagem[atividadeId] || 0) + 1,
        },
      });
    } catch (e) {
      get().mostrarToast("Não foi possível comentar.");
    }
  },

  // ---------- Um post livre, sem obra por trás ----------
  // O botão "Publicar" do feed, como um tweet solto — ver `podePublicar`
  // em lib/feed.js para o motivo de ele nunca passar pela preferência
  // "o que seus amigos veem".
  //
  // NÃO usa `publicarNoFeed` (do estanteSlice), de propósito: aquele
  // caminho existe para eventos que são efeito COLATERAL de uma ação
  // maior (marcar capítulo, mudar status) — por isso ele nunca avisa de
  // erro nem atualiza a tela na hora, "nunca trava nada" é a regra
  // certa quando publicar é secundário. Aqui publicar É a ação inteira:
  // quem aperta "Publicar" precisa ver o post aparecer, ou saber que
  // falhou. Mesmo desenho de `repostar` — tenta, recarrega o feed se
  // deu certo, avisa se não deu.
  criarPost: async (texto) => {
    const limpo = (texto || "").trim();
    if (!limpo) return;
    try {
      await publicarAtividades([
        {
          tipo: "postou",
          obra_id: null,
          dados: { legenda: limpo },
        },
      ]);
      get().carregarFeed(false);
    } catch (e) {
      // O detalhe do erro (`message`/`code` do Postgres) vai junto de
      // propósito: sem ele, "não deu certo" não diz o que corrigir — e
      // já mordemos essa exata dor com o silêncio do publicarNoFeed.
      const detalhe = (e && (e.message || e.code)) || "";
      get().mostrarToast(`Não foi possível publicar.${detalhe ? ` (${detalhe})` : ""}`);
    }
  },

  // Envia a recomendação como mensagem no chat com o amigo.
  enviarRecomendacao: async (amigoId, obra, nomeAmigo) => {
    const texto =
      `📚 Recomendo: ${obra.name}` +
      (obra.rating ? ` (dei ${obra.rating}/10)` : "") +
      (obra.link ? `\n${obra.link}` : "");
    try {
      await chatService.enviarMensagem(amigoId, texto);
      set({ recomendando: null });
      get().mostrarToast(`Recomendação enviada para ${nomeAmigo}.`);
    } catch (e) {
      get().mostrarToast(e.message || "Não foi possível enviar.");
    }
  },
});
