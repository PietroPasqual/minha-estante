import { create } from "zustand";
import * as estanteService from "../services/estanteService";

// ---------- Estado global do app ----------
// Agora o store chama a CAMADA DE SERVIÇO (services/) em vez de falar
// direto com o Supabase. Assim a lógica de dados fica isolada e testável.

export const useStore = create((set, get) => ({
  // --- sessão ---
  user: null,
  perfil: null,
  setUser: (user) => set({ user }),
  setPerfil: (perfil) => set({ perfil }),

  // --- obras da estante ---
  obras: [],
  setObras: (obras) => set({ obras }),

  // --- navegação/UI ---
  tab: "todos",
  navSecao: "lib",
  busca: "",
  filtroTipo: "",
  ordem: "recentes",
  setTab: (tab) => set({ tab }),
  setNavSecao: (navSecao) => set({ navSecao }),
  setBusca: (busca) => set({ busca }),
  setFiltroTipo: (filtroTipo) => set({ filtroTipo }),
  setOrdem: (ordem) => set({ ordem }),

  // --- ações (usam a camada de serviço) ---
  carregarObras: async () => {
    const { user } = get();
    if (!user) return;
    try {
      const obras = await estanteService.listarObras(user.id);
      set({ obras });
    } catch (e) {
      console.error("Erro ao carregar obras:", e);
    }
  },

  atualizarCap: async (id, delta) => {
    const { obras } = get();
    const obra = obras.find((o) => o.id === id);
    if (!obra) return;
    const novo = Math.max(0, (obra.chapter || 0) + delta);
    // atualizacao otimista: muda na tela ja, salva no banco depois
    set({ obras: obras.map((o) => (o.id === id ? { ...o, chapter: novo } : o)) });
    try {
      await estanteService.atualizarObra(id, { chapter: novo });
    } catch (e) {
      console.error("Erro ao salvar capitulo:", e);
    }
  },

  toggleFavorito: async (id) => {
    const { obras } = get();
    const obra = obras.find((o) => o.id === id);
    if (!obra) return;
    const novo = !obra.favorite;
    set({ obras: obras.map((o) => (o.id === id ? { ...o, favorite: novo } : o)) });
    try {
      await estanteService.atualizarObra(id, { favorite: novo });
    } catch (e) {
      console.error("Erro ao favoritar:", e);
    }
  },
}));
