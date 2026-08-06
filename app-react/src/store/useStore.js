import { create } from "zustand";
import * as estanteService from "../services/estanteService";
import * as socialService from "../services/socialService";
import * as chatService from "../services/chatService";
import * as capaService from "../services/capaService";
import { lerMeta, registrarLeitura } from "../lib/meta";
import { registrarLeituraNoBanco, leiturasRecentes } from "../services/statsService";
import { conferirVarias } from "../services/capitulosService";
import { calcularStreak, melhorStreak } from "../lib/streak";
import { ultimaDeCada } from "../lib/trilha";
import { novidadesDe, aplicarConferida, marcarComoVisto, limparNovidade } from "../lib/novidades";
import { estaArquivada, soAtivas, alternarArquivo as calcularTagsArquivo, TAG_ARQUIVO } from "../lib/arquivo";
// A preservação de referência que sustenta a memoização do Card era uma
// disciplina repetida em dezesseis `.map()` — agora é função pura com
// teste próprio. Ver lib/obras.js.
import { trocarObra, porObra, trocarVarias, trocarTodas, semObra } from "../lib/obras";
import { chegouAoFim, capTravado, reler as calcularReleitura, leituraAtual } from "../lib/releitura";
import { lerCache, gravarCache, gravarObrasNoCache } from "../lib/cache";
import { avisarNovidades, jaConferiuHoje, marcarConferidaHoje } from "../lib/notificacao";
import {
  estaOffline, erroDeRede, idTemporario, ehTemporario,
  filaAdd, filaEnviar, filaTamanho, filaLimpar,
} from "../lib/fila";

// ---------- Estado global ----------
// Substitui as ~79 variáveis globais soltas do app antigo.
// Toda escrita no banco passa pela camada de services.

let confirmTimer = null;
let toastTimer = null;
const pendenteCap = {};   // id -> gravação de capítulo aguardando (agrupa cliques)
let socialBuscadoEm = 0;  // quando o social foi carregado pela última vez

export const useStore = create((set, get) => ({
  // --- sessão ---
  user: null,
  perfil: null,
  // Sair com segurança: envia o que estiver na fila antes, para as
  // alterações feitas offline não irem parar na próxima conta (nem se
  // perderem). Se não der para enviar, avisa e deixa a escolha.
  sairComSeguranca: async () => {
    const { pendentes } = get();
    if (pendentes > 0) {
      if (estaOffline()) {
        get().mostrarToast(`${pendentes} alteração(ões) ainda não enviada(s). Conecte-se antes de sair.`);
        return false;
      }
      await get().sincronizar();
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
  setUser: (user) => {
    const anterior = get().user;
    if (anterior && anterior.id !== user?.id) {
      set({
        obras: [], novidades: {}, leituras: [], streak: { atual: 0, hojeLido: false }, melhor: 0,
        amizades: [], nomes: {}, grupos: [], membrosGrupo: {}, atividade: {}, visitas: 0,
        obrasAmigos: null,
        naoLidas: [], perfil: null, selecionadas: [], confirmarId: null,
        pastaAberta: null, amigoAberto: null, chatAberto: null, formAberto: null,
        carregando: true,
      });
    }
    set({ user });
  },
  setPerfil: (perfil) => set({ perfil }),

  // --- dados ---
  obras: [],
  carregando: true,
  setObras: (obras) => get().definirObras(obras),

  // --- UI ---
  aba: localStorage.getItem("estante:tab") || "todos",
  busca: "",
  filtroTipo: localStorage.getItem("estante:filtro-tipo") || "",
  ordem: localStorage.getItem("estante:sort") || "recent",
  viewMode: localStorage.getItem("estante:view") || "lista",
  formAberto: null,      // null | obra (editar) | {} (nova)
  secao: "lib",          // "lib" (estante), "social" ou "perfil"
  abaSocial: "amigos",   // amigos (gente + conversas) | grupos | trilha
  amigoAberto: null,     // { id, nome } — estante de amigo aberta
  amigoPerfilAberto: null,   // { id, nome } — perfil de amigo aberto
  chatAberto: null,      // { tipo: "amigo"|"grupo", id, nome }
  naoLidas: [],          // ids de amigos com mensagem não lida
  atividade: {},         // user_id -> última obra mexida
  obrasAmigos: null,     // estantes dos amigos (null = ainda carregando)
  leituras: [],          // histórico recente (sequência e mapa de calor)
  streak: { atual: 0, hojeLido: false },
  melhor: 0,
  novidades: {},         // obraId -> capítulos novos desde a última conferida
  conferindo: null,      // { feitas, total, nome } enquanto confere
  recomendando: null,    // obra escolhida para recomendar a um amigo
  historicoObra: null,   // obra com o histórico aberto
  rankingAberto: false,
  selecionadas: [],      // ids marcados no modo de seleção múltipla
  mostrarArquivadas: false,
  visitas: 0,            // visualizações da sua estante
  statsAberto: false,
  pendentes: filaTamanho(),   // quantas escritas esperam a internet
  wrappedAberto: false,
  roletaAberta: false,
  recoveryAberto: false,   // definir nova senha (link do email)
  guiaAberto: !localStorage.getItem("estante:guia-v1"),   // abre sozinho na 1ª visita
  pastaAberta: null,       // nome da coleção aberta
  tagsAtivas: [],          // filtro por tags (combinadas)
  modoTag: localStorage.getItem("estante:modo-tag") || "e",   // "e" ou "ou"
  notaMin: 0,              // nota mínima

  // --- social ---
  amizades: [],
  nomes: {},             // user_id -> { nome, nick }
  grupos: [],
  membrosGrupo: {},      // grupo_id -> [user_id]

  // --- meta semanal ---
  meta: lerMeta(),
  atualizarMeta: () => set({ meta: lerMeta() }),
  confirmarId: null,     // obra aguardando "Confirmar?"
  toast: null,           // { msg, desfazer }

  setAba: (aba) => { localStorage.setItem("estante:tab", aba); set({ aba, confirmarId: null }); },
  setBusca: (busca) => set({ busca }),
  setFiltroTipo: (filtroTipo) => { localStorage.setItem("estante:filtro-tipo", filtroTipo); set({ filtroTipo }); },
  setOrdem: (ordem) => { localStorage.setItem("estante:sort", ordem); set({ ordem }); },
  abrirForm: (obra) => set({ formAberto: obra || {} }),
  fecharForm: () => set({ formAberto: null }),
  // O perfil de amigo e a estante de amigo são desenhados POR CIMA da
  // seção, então trocar só a seção não bastava: com o perfil de alguém
  // aberto, tocar em "Perfil" continuava mostrando o perfil da pessoa —
  // parecia que você tinha entrado no perfil dela.
  abrirPerfil: () => set({ secao: "perfil", amigoAberto: null, amigoPerfilAberto: null }),
  fecharPerfil: () => set({ secao: "lib" }),
  setSecao: (secao) => set({ secao, amigoAberto: null, amigoPerfilAberto: null, confirmarId: null }),
  // trocar de aba pelo menu começa do zero: sem conversa escolhida, a
  // aba "Conversas" abre mostrando a lista (no celular ela é a tela toda)
  setAbaSocial: (abaSocial) => set({ abaSocial, amigoAberto: null, amigoPerfilAberto: null, chatAberto: null }),
  irParaSocial: (abaSocial) => set({ secao: "social", abaSocial, amigoAberto: null, amigoPerfilAberto: null, chatAberto: null }),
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
  // O chat deixou de ser um modal por cima de tudo: agora é a aba
  // "Amigos" do social, com a lista de gente ao lado. Por isso abrir uma
  // conversa de qualquer lugar (perfil, grupos) leva para lá em vez de
  // cobrir a tela.
  abrirChat: (tipo, id, nome) => set({
    secao: "social",
    abaSocial: "amigos",
    amigoAberto: null,
    amigoPerfilAberto: null,
    chatAberto: { tipo, id, nome },
    naoLidas: get().naoLidas.filter((x) => x !== id),   // abriu: deixa de ser não lida
  }),
  marcarNaoLida: (id) => set({ naoLidas: [...new Set([...get().naoLidas, id])] }),
  fecharChat: () => set({ chatAberto: null }),
  abrirStats: () => set({ statsAberto: true }),
  fecharStats: () => set({ statsAberto: false }),
  abrirWrapped: () => set({ wrappedAberto: true }),
  fecharWrapped: () => set({ wrappedAberto: false }),
  abrirRoleta: () => set({ roletaAberta: true }),
  fecharRoleta: () => set({ roletaAberta: false }),
  abrirGuia: () => set({ guiaAberto: true }),
  fecharGuia: () => set({ guiaAberto: false }),
  abrirRecovery: () => set({ recoveryAberto: true }),
  fecharRecovery: () => set({ recoveryAberto: false }),
  abrirPasta: (serie) => set({ pastaAberta: serie, confirmarId: null }),
  fecharPasta: () => set({ pastaAberta: null }),
  alternarTag: (tag) => {
    const atuais = get().tagsAtivas;
    set({ tagsAtivas: atuais.includes(tag) ? atuais.filter((t) => t !== tag) : [...atuais, tag] });
  },
  setModoTag: (modoTag) => { localStorage.setItem("estante:modo-tag", modoTag); set({ modoTag }); },
  setNotaMin: (notaMin) => set({ notaMin: Number(notaMin) || 0 }),
  limparFiltros: () => set({ tagsAtivas: [], notaMin: 0, busca: "", filtroTipo: "" }),

  // Carrega amizades, nomes e grupos de uma vez.
  carregarSocial: async (forcar = false) => {
    const { user } = get();
    if (!user) return;
    // evita repetir a busca quando a aba Social abre logo após o login
    if (!forcar && Date.now() - socialBuscadoEm < 30000) return;
    socialBuscadoEm = Date.now();
    // dados de antes aparecem na hora; a busca real vem logo atrás
    const salvo = lerCache("social", user.id);
    if (salvo) set(salvo);

    try {
      // amizades e grupos não dependem um do outro: buscam juntos
      const [amizades, { grupos, membros }] = await Promise.all([
        socialService.listarAmizades(),
        socialService.listarGrupos(user.id),
      ]);
      const ids = [...new Set(amizades.map((a) => socialService.outroLado(a, user.id)))];
      const nomes = await socialService.nomesDe(ids);

      const social = { amizades, nomes, grupos, membrosGrupo: membros };
      set(social);
      gravarCache("social", user.id, social);

      // complementos que não devem travar a tela
      const aceitos = amizades.filter((a) => a.status === "aceita").map((a) => socialService.outroLado(a, user.id));
      // uma busca só: as estantes dos amigos alimentam a trilha E a linha
      // "está lendo X" da lista. Eram duas consultas à mesma tabela, e a
      // da trilha só acontecia com a aba aberta — por isso a aba do topo
      // mostrava 0 mesmo havendo obras em comum.
      socialService.obrasDeVarios(aceitos)
        .then((obrasAmigos) => set({ obrasAmigos, atividade: ultimaDeCada(obrasAmigos) }))
        .catch(() => set({ obrasAmigos: [] }));
      socialService.totalVisitas().then((visitas) => set({ visitas })).catch(() => {});
    } catch (e) {
      get().mostrarToast("Não foi possível carregar o social.");
    }
  },

  ciclarView: () => {
    const ciclo = { lista: "grade", grade: "compacto", compacto: "kanban", kanban: "lista" };
    const viewMode = ciclo[get().viewMode] || "lista";
    localStorage.setItem("estante:view", viewMode);
    set({ viewMode });
  },

  mostrarToast: (msg, desfazer = null, ms = desfazer ? 5000 : 3200) => {
    clearTimeout(toastTimer);
    set({ toast: { msg, desfazer } });
    toastTimer = setTimeout(() => set({ toast: null }), ms);
  },
  fecharToast: () => { clearTimeout(toastTimer); set({ toast: null }); },

  // --- sincronização offline ---
  // Toda escrita passa por aqui: se não houver internet (ou se a obra
  // ainda nem existe no banco), a operação entra na fila.
  enfileirar: (op) => {
    filaAdd(op);
    set({ pendentes: filaTamanho() });
  },

  sincronizar: async () => {
    const { user, pendentes } = get();
    if (!user || estaOffline() || !pendentes) return;

    const { enviados, remapeados } = await filaEnviar({
      criar: estanteService.criarObra,
      atualizar: estanteService.atualizarObra,
      remover: estanteService.removerObra,
    });

    if (Object.keys(remapeados).length) {
      // `remapeados` já é id-antigo -> id-novo, que é exatamente a forma
      // que `trocarVarias` espera, só que o valor é o id cru
      const paraId = {};
      for (const antigo in remapeados) paraId[antigo] = { id: remapeados[antigo] };
      get().definirObras(trocarVarias(get().obras, paraId));
    }
    set({ pendentes: filaTamanho() });

    if (enviados) {
      get().mostrarToast(enviados === 1
        ? "Sincronizado: 1 alteração enviada."
        : `Sincronizado: ${enviados} alterações enviadas.`);
    }
  },

  // Atualiza a estante E o cache de uma vez. Usar isto em vez de
  // set({ obras }) evita que o cache fique parado no momento do
  // carregamento — era o que fazia o app reabrir com números antigos.
  definirObras: (obras) => {
    set({ obras });
    const { user } = get();
    if (user) gravarObrasNoCache(user.id, obras);
  },

  // --- ações de dados ---
  carregarObras: async () => {
    const { user } = get();
    if (!user) return;

    // mostra o que já se sabe enquanto a rede responde
    const salvas = lerCache("obras", user.id);
    if (salvas && salvas.length) {
      set({ obras: salvas, novidades: novidadesDe(salvas), carregando: false });
    } else {
      set({ carregando: true });
    }

    try {
      const obras = await estanteService.listarObras(user.id);
      set({ obras, novidades: novidadesDe(obras) });
      gravarObrasNoCache(user.id, obras);

      // histórico de leituras: alimenta sequência e mapa de calor
      // Histórico de leituras: 6 meses de dados só para a sequência e o
      // mapa de calor. Vem do cache na hora; a busca real espera a tela
      // assentar para não competir com o que o usuário quer ver primeiro.
      const guardadas = lerCache("leituras", user.id);
      if (guardadas) {
        set({ leituras: guardadas, streak: calcularStreak(guardadas), melhor: melhorStreak(guardadas) });
      }
      const buscarHistorico = () => leiturasRecentes()
        .then((leituras) => {
          set({ leituras, streak: calcularStreak(leituras), melhor: melhorStreak(leituras) });
          gravarCache("leituras", user.id, leituras);
        })
        .catch(() => {});

      if (typeof requestIdleCallback === "function") requestIdleCallback(buscarHistorico, { timeout: 3000 });
      else setTimeout(buscarHistorico, 1200);
    } catch (e) {
      get().mostrarToast("Erro ao carregar a estante.");
    } finally {
      set({ carregando: false });
    }
  },

  // Confere nas APIs se saíram capítulos novos nas obras em andamento.
  conferirNovidades: async () => {
    const { obras, conferindo } = get();
    if (conferindo) return;

    // Mangá e anime são os dois tipos com fonte boa (MangaDex/AniList).
    // Série, dorama, filme e livro passam pelo AniList também, mas a
    // cobertura é fraca demais para valer a espera de 350ms por obra —
    // seria uma barra de progresso longa para quase nada.
    const alvo = soAtivas(get().obras).filter(
      (o) => o.status === "lendo" && (o.tipo === "manga" || o.tipo === "anime")
    );
    if (!alvo.length) { get().mostrarToast("Nenhum mangá ou anime em leitura para conferir."); return; }

    set({ conferindo: { feitas: 0, total: alvo.length, nome: "" } });
    try {
      const resultados = await conferirVarias(alvo, (feitas, total, nome) =>
        set({ conferindo: { feitas, total, nome } })
      );
      const { novidades, atualizar } = aplicarConferida(alvo, resultados);

      // grava no banco e no estado o que mudou: o total e/ou a situação
      // da publicação (uma obra pode ter só um dos dois para atualizar)
      if (atualizar.length) {
        // um índice em vez de um find() por obra: com a estante grande
        // isto era uma varredura da lista de atualizações para cada obra
        const porId = new Map(atualizar.map(({ id, ...campos }) => [id, campos]));
        get().definirObras(trocarVarias(get().obras, porId));
        await Promise.all(atualizar.map(({ id, ...campos }) =>
          get().salvarCampos(id, campos, "dados da obra")
        ));
      }

      set({ novidades });
      marcarConferidaHoje();
      avisarNovidades(novidades, get().obras);   // notificação do sistema
      const n = Object.keys(novidades).length;
      get().mostrarToast(
        n === 0 ? "Nenhum capítulo novo por enquanto."
          : n === 1 ? "1 obra com capítulo novo!"
          : `${n} obras com capítulos novos!`
      );
    } catch (e) {
      get().mostrarToast("Não foi possível conferir agora.");
    } finally {
      set({ conferindo: null });
    }
  },

  // Confere sozinho ao abrir o app, no máximo uma vez por dia.
  conferirSeNecessario: () => {
    if (jaConferiuHoje()) return;
    if (soAtivas(get().obras).filter((o) => o.status === "lendo" && o.tipo === "manga").length === 0) return;
    setTimeout(() => get().conferirNovidades(), 4000);   // deixa a tela carregar antes
  },

  // Marca as novidades de uma obra como vistas (ao ler ou abrir).
  // Abre a escolha de amigo para recomendar uma obra.
  recomendar: (obra) => {
    const { amizades, user } = get();
    if (!amizades.some((a) => a.status === "aceita")) {
      get().mostrarToast("Adicione um amigo primeiro para recomendar obras.");
      return;
    }
    set({ recomendando: obra });
  },
  fecharRecomendar: () => set({ recomendando: null }),
  abrirHistorico: (obra) => set({ historicoObra: obra }),
  fecharHistorico: () => set({ historicoObra: null }),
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
    if (selecionadas.length) { set({ selecionadas: [] }); return; }   // já ativo: cancela
    if (obras.length) set({ selecionadas: [obras[0].id] });
  },

  // Aplica a mesma mudança em todas as obras marcadas.
  aplicarEmLote: async (campos, descricao) => {
    const { selecionadas, obras } = get();
    if (!selecionadas.length) return;

    set({ selecionadas: [] });
    get().definirObras(trocarTodas(obras, selecionadas, campos));

    // as gravações não dependem umas das outras: vão juntas em vez de
    // uma de cada vez (10 obras eram 10 esperas em fila)
    await Promise.all(selecionadas.map((id) => get().salvarCampos(id, campos, descricao)));
    get().mostrarToast(
      selecionadas.length === 1 ? `1 obra atualizada.` : `${selecionadas.length} obras atualizadas.`
    );
  },

  // Arquivar/desarquivar (usa uma tag reservada, sem coluna nova no banco).
  alternarArquivo: async (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    const tags = calcularTagsArquivo(obra);   // função da lib, não esta ação
    const arquivando = !estaArquivada(obra);
    get().definirObras(trocarObra(get().obras, id, { tags }));
    await get().salvarCampos(id, { tags }, "arquivamento");
    get().mostrarToast(arquivando ? `"${obra.name}" foi arquivada.` : `"${obra.name}" voltou para a estante.`);
  },

  // Arquiva tudo que estiver marcado.
  arquivarSelecionadas: async () => {
    const { selecionadas, obras } = get();
    if (!selecionadas.length) return;
    set({ selecionadas: [] });

    // um índice das obras: com muitas marcadas, o find() por id fazia uma
    // varredura da estante inteira para cada seleção
    const porId = new Map(obras.map((o) => [o.id, o]));
    const paraArquivar = selecionadas
      .map((id) => porId.get(id))
      .filter((o) => o && !estaArquivada(o))
      .map((o) => ({ id: o.id, tags: [...(o.tags || []), TAG_ARQUIVO] }));

    if (!paraArquivar.length) { get().mostrarToast("Essas obras já estavam arquivadas."); return; }

    // atualiza a tela de uma vez só, depois envia tudo em paralelo
    // id -> MUDANÇA (e não id -> tags): `trocarVarias` espalha o valor
    // sobre a obra, e um array espalhado viraria `{ 0: "_arquivada" }`.
    const mapa = Object.fromEntries(paraArquivar.map((x) => [x.id, { tags: x.tags }]));
    get().definirObras(trocarVarias(get().obras, mapa));
    await Promise.all(paraArquivar.map((x) => get().salvarCampos(x.id, { tags: x.tags }, "arquivamento")));
    // conta o que realmente foi arquivado: as já arquivadas ficam de fora
    const n = paraArquivar.length;
    get().mostrarToast(n === 1 ? "1 obra arquivada." : `${n} obras arquivadas.`);
  },

  // Envia a recomendação como mensagem no chat com o amigo.
  enviarRecomendacao: async (amigoId, obra, nomeAmigo) => {
    const texto = `📚 Recomendo: ${obra.name}` +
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

  verNovidade: (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    limparNovidade(id, obra.last_chapter);
    const n = { ...get().novidades };
    delete n[id];
    set({ novidades: n });
  },

  // Primeira vez: guarda o estado atual para as próximas comparações.
  iniciarNovidades: () => { marcarComoVisto(get().obras); },

  mudarCap: (id, delta) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    // Obra finalizada não mexe mais no capítulo. É a trava que faz a
    // contagem de releitura valer alguma coisa — ver lib/releitura.js.
    if (capTravado(obra)) return;
    const novo = Math.max(0, (Number(obra.chapter) || 0) + delta);
    get().definirObras(trocarObra(get().obras, id, { chapter: novo }));
    if (delta > 0) {
      set({ meta: registrarLeitura(delta) });        // conta para a meta semanal
      const h = new Date().getHours();
      if (h < 5) localStorage.setItem("achv:coruja", "1");  // conquista Coruja
    }
    if (delta > 0 && get().novidades[id]) get().verNovidade(id);
    get().agendarSalvarCap(id, novo, delta);
    // depois de agendar: o `obra` daqui ainda é o de ANTES, que é
    // justamente o que `chegouAoFim` precisa para saber se a linha foi
    // atravessada agora ou já tinha sido
    if (chegouAoFim(obra, novo)) get().finalizarSozinha(id);
  },

  // Agrupa cliques rápidos no +/− numa única gravação.
  // Sem isso, avançar 10 capítulos = 10 requisições ao banco.
  agendarSalvarCap: (id, novo, delta) => {
    const p = pendenteCap[id] || { delta: 0 };
    clearTimeout(p.timer);
    pendenteCap[id] = {
      valor: novo,
      delta: p.delta + delta,
      timer: setTimeout(() => get().gravarCapPendente(id), 450),
    };
  },

  // Grava uma pendência específica agora (usada pelo timer e pelo flush).
  gravarCapPendente: async (id) => {
    const p = pendenteCap[id];
    if (!p) return;
    clearTimeout(p.timer);
    delete pendenteCap[id];
    // o histórico alimenta só o gráfico: se ele falhar (ou nem chegar a
    // ser uma Promise), o capítulo em si ainda precisa ser gravado
    if (p.delta > 0) {
      try { registrarLeituraNoBanco(id, p.delta).catch(() => {}); } catch (e) { /* não bloqueia */ }
    }
    await get().salvarCampos(id, { chapter: p.valor }, "capítulo");
  },

  // Descarrega tudo que está esperando. Chamado ao esconder/fechar a
  // página: sem isso, clicar no + e sair na mesma hora perderia o capítulo.
  gravarCapsPendentes: () => {
    Object.keys(pendenteCap).forEach((id) => get().gravarCapPendente(id));
  },

  // Define o capítulo digitado direto no card (grava na hora, sem esperar).
  definirCap: async (id, valor) => {
    const novo = Math.max(0, Number(valor) || 0);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    if (capTravado(obra)) return;   // mesma trava do +/−

    // cancela uma gravação agrupada pendente desta obra: senão o timer
    // dispararia depois e sobrescreveria o valor digitado
    const p = pendenteCap[id];
    let deltaPendente = 0;
    if (p) {
      clearTimeout(p.timer);
      deltaPendente = p.delta;
      delete pendenteCap[id];
    }

    if (novo === Number(obra.chapter) && !deltaPendente) return;

    const delta = novo - Number(obra.chapter || 0) + deltaPendente;
    get().definirObras(trocarObra(get().obras, id, { chapter: novo }));
    if (delta > 0) {
      set({ meta: registrarLeitura(Math.max(0, novo - Number(obra.chapter || 0))) });
      // idem: o histórico é acessório, o capítulo não pode ficar sem gravar
      try { registrarLeituraNoBanco(id, delta).catch(() => {}); } catch (e) { /* não bloqueia */ }
    }
    await get().salvarCampos(id, { chapter: novo }, "capítulo");
    if (chegouAoFim(obra, novo)) get().finalizarSozinha(id);
  },

  // ---------- Chegou no fim: finaliza sozinha ----------
  // COM Desfazer, e isso não é enfeite. O total vem de uma API, e a API
  // às vezes está atrasada: o MangaDex dizia que Lookism tinha 618
  // capítulos enquanto a obra continuava saindo. Sem o desfazer, marcar
  // o capítulo 618 jogaria a obra em "Finalizado" e travaria o +, e a
  // saída seria arrastar de volta no kanban sem entender o que houve.
  finalizarSozinha: (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra || obra.status === "finalizado") return;
    const anterior = obra.status;

    get().definirObras(trocarObra(get().obras, id, { status: "finalizado" }));
    // "Chegou ao fim" serve para mangá, série e filme igualmente —
    // "finalizada" pediria concordância diferente em cada tipo.
    get().mostrarToast(`🏁 Chegou ao fim de "${obra.name}"!`,
      () => {
        get().fecharToast();
        get().definirObras(trocarObra(get().obras, id, { status: anterior }));
        get().salvarCampos(id, { status: anterior }, "status");
      });
    get().salvarCampos(id, { status: "finalizado" }, "status");
  },

  // ---------- Reler ----------
  // A saída da trava, e o que faz a contagem existir. Zera o capítulo,
  // devolve a obra para "Lendo" e guarda a data desta releitura.
  reler: async (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;

    // qualquer gravação de capítulo em voo é de ANTES do recomeço:
    // deixá-la disparar depois sobrescreveria o zero
    const p = pendenteCap[id];
    if (p) { clearTimeout(p.timer); delete pendenteCap[id]; }

    const mudanca = calcularReleitura(obra);
    get().definirObras(trocarObra(get().obras, id, mudanca));
    get().mostrarToast(`"${obra.name}" — ${leituraAtual(mudanca)}ª vez começando agora.`);
    await get().salvarReleitura(id, mudanca);
  },

  // A coluna `releituras` só existe depois do supabase/releituras.sql.
  // Sem ela, o PostgREST recusa a gravação INTEIRA (código 42703) e a
  // obra nem voltaria para "Lendo". Então: tenta com; se o banco disser
  // que não conhece a coluna, grava o resto e segue. Perde-se a
  // contagem, não a releitura.
  salvarReleitura: async (id, mudanca) => {
    const { releituras, ...semContagem } = mudanca;
    try {
      await estanteService.atualizarObra(id, mudanca);
    } catch (e) {
      if (erroDeRede(e) || estaOffline() || ehTemporario(id)) {
        get().enfileirar({ t: "update", id, fields: mudanca });
        get().mostrarToast("Sem conexão — releitura guardada no aparelho.");
      } else if (String(e && e.code) === "42703" || /releituras/.test(String(e && e.message))) {
        await get().salvarCampos(id, semContagem, "releitura");
      } else {
        get().mostrarToast("Não foi possível salvar a releitura.");
        get().reverterObra(id);
      }
    }
  },

  toggleFavorito: async (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    const favorite = !obra.favorite;
    get().definirObras(trocarObra(get().obras, id, { favorite }));
    await get().salvarCampos(id, { favorite }, "favorito");
  },

  mudarStatus: async (id, status) => {
    get().definirObras(trocarObra(get().obras, id, { status }));
    await get().salvarCampos(id, { status }, "status");
  },

  // Grava campos de uma obra, caindo para a fila quando não dá.
  salvarCampos: async (id, campos, oque) => {
    if (estaOffline() || ehTemporario(id)) {
      get().enfileirar({ t: "update", id, fields: campos });
      return;
    }
    try {
      await estanteService.atualizarObra(id, campos);
    } catch (e) {
      if (erroDeRede(e)) {
        get().enfileirar({ t: "update", id, fields: campos });
        get().mostrarToast("Sem conexão — alteração guardada no aparelho.");
      } else {
        // Recusa do banco (regra violada, permissão, campo fora de
        // faixa): a tela já mostrava o valor novo, porque a alteração é
        // aplicada antes de sair. Sem desfazer, o app AVISA que falhou e
        // continua exibindo o que o servidor não tem — e o valor some
        // sozinho no próximo carregamento, parecendo perda de dado.
        get().mostrarToast(`Não foi possível salvar o ${oque}.`);
        get().reverterObra(id);
      }
    }
  },

  // Recoloca na tela o que o banco realmente tem para uma obra.
  reverterObra: async (id) => {
    try {
      const real = await estanteService.lerObra(id);
      // `porObra` e não `trocarObra`: aqui a intenção é DESCARTAR o que a
      // tela tinha e ficar com o que o banco respondeu. Mesclar deixaria
      // sobreviver justamente o campo que o servidor recusou.
      get().definirObras(
        real
          ? porObra(get().obras, id, real)
          // sumiu do banco (apagada em outro aparelho): sai da lista
          : semObra(get().obras, id)
      );
    } catch (e) {
      // sem resposta agora: a tela fica como está e o próximo
      // carregamento acerta. Insistir aqui só empilharia erro em cima
      // de erro.
    }
  },

  salvarObra: async (dados) => {
    const { user, formAberto } = get();
    const editando = formAberto && formAberto.id;

    // Editar sem rede tem de virar UPDATE na fila. Enfileirar um insert
    // (o que acontecia) criava uma cópia da obra quando a conexão
    // voltava, e a edição sumia da original.
    const guardarEdicao = (id) => {
      get().enfileirar({ t: "update", id, fields: dados });
      set({ formAberto: null });
      get().definirObras(trocarObra(get().obras, id, dados));
      get().mostrarToast(estaOffline()
        ? "Sem conexão — alteração guardada no aparelho."
        : "Obra atualizada.");
    };

    // obra criada offline ainda não existe no banco: o update se funde
    // ao insert que está esperando na fila
    if (editando && (estaOffline() || ehTemporario(formAberto.id))) {
      guardarEdicao(formAberto.id);
      return;
    }

    try {
      if (editando) {
        const atualizada = await estanteService.atualizarObra(formAberto.id, dados);
        set({ formAberto: null });
        get().definirObras(trocarObra(get().obras, formAberto.id, atualizada));
        get().mostrarToast("Obra atualizada.");
      } else {
        const obra = { ...dados, user_id: user.id };
        if (estaOffline()) {
          const tmp = idTemporario();
          get().enfileirar({ t: "insert", tmp, obra });
          const agora = new Date().toISOString();
          set({ formAberto: null });
          get().definirObras([{ ...obra, id: tmp, created_at: agora, updated_at: agora }, ...get().obras]);
          get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.");
          return;
        }
        const nova = await estanteService.criarObra(obra);
        set({ formAberto: null });
        get().definirObras([nova, ...get().obras]);
        get().mostrarToast("Obra adicionada.");
      }
    } catch (e) {
      if (!erroDeRede(e)) {
        get().mostrarToast("Não foi possível salvar.");
      } else if (editando) {
        guardarEdicao(formAberto.id);
      } else {
        const tmp = idTemporario();
        const obra = { ...dados, user_id: user.id };
        get().enfileirar({ t: "insert", tmp, obra });
        const agora = new Date().toISOString();
        set({ formAberto: null });
        get().definirObras([{ ...obra, id: tmp, created_at: agora, updated_at: agora }, ...get().obras]);
        get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.");
      }
    }
  },

  // Copia uma obra da estante do amigo para a sua, guardando de quem veio.
  importarDoAmigo: async (obra, deQuem) => {
    const { user, obras } = get();
    if (obras.some((o) => (o.name || "").toLowerCase() === (obra.name || "").toLowerCase())) {
      get().mostrarToast("Essa obra já está na sua estante.");
      return;
    }
    try {
      const nova = await estanteService.criarObra({
        user_id: user.id,
        name: obra.name,
        tipo: obra.tipo || "manga",
        chapter: 0,
        status: "comecar",
        cover_url: obra.cover_url || null,
        link: obra.link || null,
        last_chapter: obra.last_chapter ?? null,
        tags: obra.tags || [],
        compartilhada_de: deQuem,
      });
      get().definirObras([nova, ...obras]);
      get().mostrarToast(`"${obra.name}" foi para sua fila de leitura.`);
    } catch (e) {
      get().mostrarToast("Não foi possível importar a obra.");
    }
  },

  // Primeiro clique pede confirmação; o segundo exclui (com Desfazer de 5s).
  pedirExclusao: (id) => {
    if (get().confirmarId !== id) {
      clearTimeout(confirmTimer);
      set({ confirmarId: id });
      confirmTimer = setTimeout(() => set({ confirmarId: null }), 3000);
      return;
    }
    clearTimeout(confirmTimer);
    // descarta gravação de capítulo pendente: a obra está saindo, não faz
    // sentido gastar uma requisição atualizando algo que será apagado
    const pend = pendenteCap[id];
    if (pend) { clearTimeout(pend.timer); delete pendenteCap[id]; }

    const obra = get().obras.find((o) => o.id === id);
    set({ confirmarId: null });
    get().definirObras(semObra(get().obras, id));

    let cancelado = false;
    get().mostrarToast(`"${obra ? obra.name : "Obra"}" excluída.`, () => {
      cancelado = true;
      if (obra) get().definirObras([obra, ...get().obras]);
      get().fecharToast();
    });
    setTimeout(async () => {
      if (cancelado) return;
      if (estaOffline() || ehTemporario(id)) { get().enfileirar({ t: "delete", id }); return; }
      try {
        await estanteService.removerObra(id);
        // a capa que VOCÊ enviou some junto — mas só depois de a obra
        // sair do banco de verdade, e só se nenhuma outra obra sua
        // ainda apontar para o mesmo arquivo
        const capa = obra && obra.cover_url;
        if (capa && !get().obras.some((o) => o.cover_url === capa)) {
          capaService.apagarCapa(capa, get().user?.id);
        }
      } catch (e) {
        if (erroDeRede(e)) get().enfileirar({ t: "delete", id });
        else get().mostrarToast("Não foi possível excluir.");
      }
    }, 5200);
  },
}));
