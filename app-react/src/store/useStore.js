import { create } from "zustand";
import * as estanteService from "../services/estanteService";
import * as socialService from "../services/socialService";
import { lerMeta, registrarLeitura } from "../lib/meta";
import { registrarLeituraNoBanco } from "../services/statsService";
import {
  estaOffline, erroDeRede, idTemporario, ehTemporario,
  filaAdd, filaEnviar, filaTamanho,
} from "../lib/fila";

// ---------- Estado global ----------
// Substitui as ~79 variáveis globais soltas do app antigo.
// Toda escrita no banco passa pela camada de services.

let confirmTimer = null;
let toastTimer = null;

export const useStore = create((set, get) => ({
  // --- sessão ---
  user: null,
  perfil: null,
  setUser: (user) => set({ user }),
  setPerfil: (perfil) => set({ perfil }),

  // --- dados ---
  obras: [],
  carregando: true,
  setObras: (obras) => set({ obras }),

  // --- UI ---
  aba: localStorage.getItem("estante:tab") || "todos",
  busca: "",
  filtroTipo: localStorage.getItem("estante:filtro-tipo") || "",
  ordem: localStorage.getItem("estante:sort") || "recent",
  viewMode: localStorage.getItem("estante:view") || "lista",
  formAberto: null,      // null | obra (editar) | {} (nova)
  perfilAberto: false,   // modal do perfil
  secao: "lib",          // "lib" (estante) ou "social"
  abaSocial: "amigos",   // amigos | grupos | trilha
  amigoAberto: null,     // { id, nome } — estante de amigo aberta
  chatAberto: null,      // { tipo: "amigo"|"grupo", id, nome }
  naoLidas: [],          // ids de amigos com mensagem não lida
  atividade: {},         // user_id -> última obra mexida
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
  abrirPerfil: () => set({ perfilAberto: true }),
  fecharPerfil: () => set({ perfilAberto: false }),
  setSecao: (secao) => set({ secao, amigoAberto: null, confirmarId: null }),
  setAbaSocial: (abaSocial) => set({ abaSocial, amigoAberto: null }),
  irParaSocial: (abaSocial) => set({ secao: "social", abaSocial, amigoAberto: null }),
  abrirEstanteAmigo: (id, nome) => {
    socialService.registrarVisita(id);
    set({ amigoAberto: { id, nome }, confirmarId: null });
  },
  fecharEstanteAmigo: () => set({ amigoAberto: null }),
  abrirChat: (tipo, id, nome) => set({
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
  carregarSocial: async () => {
    const { user } = get();
    if (!user) return;
    try {
      const amizades = await socialService.listarAmizades();
      const ids = [...new Set(amizades.map((a) => socialService.outroLado(a, user.id)))];
      const [nomes, { grupos, membros }] = await Promise.all([
        socialService.nomesDe(ids),
        socialService.listarGrupos(user.id),
      ]);
      set({ amizades, nomes, grupos, membrosGrupo: membros });

      // complementos que não devem travar a tela
      const aceitos = amizades.filter((a) => a.status === "aceita").map((a) => socialService.outroLado(a, user.id));
      socialService.atividadeDeAmigos(aceitos).then((atividade) => set({ atividade })).catch(() => {});
      socialService.totalVisitas().then((visitas) => set({ visitas })).catch(() => {});
    } catch (e) {
      get().mostrarToast("Não foi possível carregar o social.");
    }
  },

  ciclarView: () => {
    const ciclo = { lista: "grade", grade: "compacto", compacto: "lista" };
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
      set({ obras: get().obras.map((o) => (remapeados[o.id] ? { ...o, id: remapeados[o.id] } : o)) });
    }
    set({ pendentes: filaTamanho() });

    if (enviados) {
      get().mostrarToast(enviados === 1
        ? "Sincronizado: 1 alteração enviada."
        : `Sincronizado: ${enviados} alterações enviadas.`);
    }
  },

  // --- ações de dados ---
  carregarObras: async () => {
    const { user } = get();
    if (!user) return;
    set({ carregando: true });
    try {
      set({ obras: await estanteService.listarObras(user.id) });
    } catch (e) {
      get().mostrarToast("Erro ao carregar a estante.");
    } finally {
      set({ carregando: false });
    }
  },

  mudarCap: async (id, delta) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    const novo = Math.max(0, (Number(obra.chapter) || 0) + delta);
    set({ obras: get().obras.map((o) => (o.id === id ? { ...o, chapter: novo } : o)) });
    if (delta > 0) {
      set({ meta: registrarLeitura(delta) });        // conta para a meta semanal
      registrarLeituraNoBanco(id, delta).catch(() => {});   // alimenta o gráfico
      const h = new Date().getHours();
      if (h < 5) localStorage.setItem("achv:coruja", "1");  // conquista Coruja
    }
    await get().salvarCampos(id, { chapter: novo }, "capítulo");
  },

  // Define o capítulo digitado direto no card.
  definirCap: async (id, valor) => {
    const novo = Math.max(0, Number(valor) || 0);
    const obra = get().obras.find((o) => o.id === id);
    if (!obra || novo === Number(obra.chapter)) return;
    const delta = novo - Number(obra.chapter || 0);
    set({ obras: get().obras.map((o) => (o.id === id ? { ...o, chapter: novo } : o)) });
    if (delta > 0) {
      set({ meta: registrarLeitura(delta) });
      registrarLeituraNoBanco(id, delta).catch(() => {});
    }
    await get().salvarCampos(id, { chapter: novo }, "capítulo");
  },

  toggleFavorito: async (id) => {
    const obra = get().obras.find((o) => o.id === id);
    if (!obra) return;
    const favorite = !obra.favorite;
    set({ obras: get().obras.map((o) => (o.id === id ? { ...o, favorite } : o)) });
    await get().salvarCampos(id, { favorite }, "favorito");
  },

  mudarStatus: async (id, status) => {
    set({ obras: get().obras.map((o) => (o.id === id ? { ...o, status } : o)) });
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
        get().mostrarToast(`Não foi possível salvar o ${oque}.`);
      }
    }
  },

  salvarObra: async (dados) => {
    const { user, formAberto } = get();
    const editando = formAberto && formAberto.id;
    try {
      if (editando) {
        const atualizada = await estanteService.atualizarObra(formAberto.id, dados);
        set({
          obras: get().obras.map((o) => (o.id === formAberto.id ? { ...o, ...atualizada } : o)),
          formAberto: null,
        });
        get().mostrarToast("Obra atualizada.");
      } else {
        const obra = { ...dados, user_id: user.id };
        if (estaOffline()) {
          const tmp = idTemporario();
          get().enfileirar({ t: "insert", tmp, obra });
          const agora = new Date().toISOString();
          set({ obras: [{ ...obra, id: tmp, created_at: agora, updated_at: agora }, ...get().obras], formAberto: null });
          get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.");
          return;
        }
        const nova = await estanteService.criarObra(obra);
        set({ obras: [nova, ...get().obras], formAberto: null });
        get().mostrarToast("Obra adicionada.");
      }
    } catch (e) {
      if (erroDeRede(e)) {
        const tmp = idTemporario();
        const obra = { ...dados, user_id: user.id };
        get().enfileirar({ t: "insert", tmp, obra });
        const agora = new Date().toISOString();
        set({ obras: [{ ...obra, id: tmp, created_at: agora, updated_at: agora }, ...get().obras], formAberto: null });
        get().mostrarToast("Sem conexão — salvo no aparelho, envio quando voltar.");
      } else {
        get().mostrarToast("Não foi possível salvar.");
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
      set({ obras: [nova, ...obras] });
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
    const obra = get().obras.find((o) => o.id === id);
    set({ confirmarId: null, obras: get().obras.filter((o) => o.id !== id) });

    let cancelado = false;
    get().mostrarToast(`"${obra ? obra.name : "Obra"}" excluída.`, () => {
      cancelado = true;
      if (obra) set({ obras: [obra, ...get().obras] });
      get().fecharToast();
    });
    setTimeout(async () => {
      if (cancelado) return;
      if (estaOffline() || ehTemporario(id)) { get().enfileirar({ t: "delete", id }); return; }
      try {
        await estanteService.removerObra(id);
      } catch (e) {
        if (erroDeRede(e)) get().enfileirar({ t: "delete", id });
        else get().mostrarToast("Não foi possível excluir.");
      }
    }, 5200);
  },
}));
