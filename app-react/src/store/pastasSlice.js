import * as pastaService from "../services/pastaService";
import {
  caminhoDaPasta,
  descendentesDaPasta,
  nomeDuplicadoEntreIrmas,
  normalizarNomePasta,
  podeMoverPasta,
} from "../lib/hierarquiaPastas";

const mensagemDoErro = (erro) => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Sem conexão — tente mover a pasta novamente quando a internet voltar.";
  }
  if (erro?.code === "23505") return "Já existe uma pasta com esse nome neste local.";
  if (erro?.message?.includes("ciclo")) return "Uma pasta não pode ficar dentro dela mesma.";
  if (erro?.message?.includes("níveis")) return "A pasta ultrapassaria o limite de 8 níveis.";
  if (erro?.code === "42501") return "Sua sessão não tem permissão para alterar esta pasta.";
  return "Não foi possível alterar a pasta.";
};

export const criarPastasSlice = (set, get) => ({
  pastasHierarquicas: [],
  pastasStatus: "inicial",
  pastaAtualId: null,
  gerenciarPastasAberto: false,

  carregarPastas: async () => {
    if (get().pastasStatus === "carregando") return;
    set({ pastasStatus: "carregando" });
    try {
      const pastas = await pastaService.listarPastas();
      set({ pastasHierarquicas: pastas, pastasStatus: "disponivel" });
    } catch (erro) {
      if (pastaService.estruturaPastasAusente(erro)) {
        set({ pastasHierarquicas: [], pastasStatus: "legado", pastaAtualId: null });
        return;
      }
      set({ pastasStatus: "erro" });
      get().mostrarToast("Não foi possível carregar as pastas. A estante antiga foi mantida.");
    }
  },

  abrirPastaHierarquica: (id) => set({ pastaAtualId: id || null, confirmarId: null }),
  voltarPastaHierarquica: () => {
    const caminho = caminhoDaPasta(get().pastasHierarquicas, get().pastaAtualId);
    set({ pastaAtualId: caminho.at(-2)?.id || null });
  },
  abrirGerenciadorPastas: () => set({ gerenciarPastasAberto: true }),
  fecharGerenciadorPastas: () => set({ gerenciarPastasAberto: false }),

  criarPastaHierarquica: async (nome, parentId = null) => {
    const limpo = String(nome || "").trim().replace(/\s+/g, " ");
    if (!limpo || normalizarNomePasta(limpo).length > 80) {
      get().mostrarToast("Use um nome de pasta entre 1 e 80 caracteres.");
      return false;
    }
    if (nomeDuplicadoEntreIrmas(get().pastasHierarquicas, limpo, parentId)) {
      get().mostrarToast("Já existe uma pasta com esse nome neste local.");
      return false;
    }
    try {
      const criada = await pastaService.criarPasta(limpo, parentId);
      set({ pastasHierarquicas: [...get().pastasHierarquicas, criada] });
      get().mostrarToast("Pasta criada.");
      return true;
    } catch (erro) {
      get().mostrarToast(mensagemDoErro(erro));
      return false;
    }
  },

  renomearPastaHierarquica: async (id, nome) => {
    const atual = get().pastasHierarquicas.find((pasta) => pasta.id === id);
    const limpo = String(nome || "").trim().replace(/\s+/g, " ");
    if (!atual || !limpo) return false;
    if (nomeDuplicadoEntreIrmas(get().pastasHierarquicas, limpo, atual.parent_id, id)) {
      get().mostrarToast("Já existe uma pasta com esse nome neste local.");
      return false;
    }
    try {
      const salva = await pastaService.atualizarPasta(id, { nome: limpo });
      set({
        pastasHierarquicas: get().pastasHierarquicas.map((pasta) =>
          pasta.id === id ? salva : pasta
        ),
      });
      get().mostrarToast("Pasta renomeada.");
      return true;
    } catch (erro) {
      get().mostrarToast(mensagemDoErro(erro));
      return false;
    }
  },

  moverPastaHierarquica: async (id, parentId = null) => {
    if (!podeMoverPasta(get().pastasHierarquicas, id, parentId)) {
      get().mostrarToast("Uma pasta não pode ficar dentro dela mesma.");
      return false;
    }
    try {
      const salva = await pastaService.atualizarPasta(id, { parent_id: parentId || null });
      set({
        pastasHierarquicas: get().pastasHierarquicas.map((pasta) =>
          pasta.id === id ? salva : pasta
        ),
      });
      get().mostrarToast("Pasta movida.");
      return true;
    } catch (erro) {
      get().mostrarToast(mensagemDoErro(erro));
      return false;
    }
  },

  moverObrasParaPasta: async (ids, pastaId = null) => {
    if (!ids?.length) return false;
    try {
      await pastaService.moverObrasParaPasta(ids, pastaId);
      const alvos = new Set(ids);
      get().definirObras(
        get().obras.map((obra) => (alvos.has(obra.id) ? { ...obra, pasta_id: pastaId || null } : obra))
      );
      set({ selecionadas: [] });
      get().mostrarToast(ids.length === 1 ? "Obra movida." : `${ids.length} obras movidas.`);
      return true;
    } catch (erro) {
      get().mostrarToast(mensagemDoErro(erro));
      return false;
    }
  },

  excluirPastaHierarquica: async (id, destino) => {
    try {
      const pastas = get().pastasHierarquicas;
      const alvo = pastas.find((pasta) => pasta.id === id);
      if (!alvo) return false;
      const removidas = descendentesDaPasta(pastas, id);
      removidas.add(id);
      await pastaService.excluirPasta(id, destino);
      if (destino === "pai") {
        set({
          pastasHierarquicas: pastas
            .filter((pasta) => pasta.id !== id)
            .map((pasta) =>
              pasta.parent_id === id ? { ...pasta, parent_id: alvo.parent_id || null } : pasta
            ),
          pastaAtualId: get().pastaAtualId === id ? alvo.parent_id || null : get().pastaAtualId,
        });
        get().definirObras(
          get().obras.map((obra) =>
            obra.pasta_id === id ? { ...obra, pasta_id: alvo.parent_id || null } : obra
          )
        );
      } else {
        set({
          pastasHierarquicas: pastas.filter((pasta) => !removidas.has(pasta.id)),
          pastaAtualId: removidas.has(get().pastaAtualId) ? null : get().pastaAtualId,
        });
        get().definirObras(
          get().obras.map((obra) =>
            removidas.has(obra.pasta_id) ? { ...obra, pasta_id: null } : obra
          )
        );
      }
      get().mostrarToast("Pasta excluída. Nenhuma obra foi apagada.");
      return true;
    } catch (erro) {
      get().mostrarToast(mensagemDoErro(erro));
      return false;
    }
  },
});
