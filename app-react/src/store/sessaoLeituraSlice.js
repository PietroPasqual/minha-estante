import { escrever, ler } from "../lib/armazenamento";
import {
  CHAVE_SOM_SESSAO,
  acrescentarAoTimer,
  cancelarTimer,
  criarSessaoLeitura,
  criarTimer,
  lerPainelSessao,
  pausarTimer,
  persistirPainelSessao,
  persistirSessaoLeitura,
  reconciliarTimer,
  restaurarSessaoLeitura,
  retomarTimer,
} from "../lib/sessaoLeitura";

const restaurada = restaurarSessaoLeitura();

const gravarSessao = (set, sessao, extras = {}) => {
  const atualizada = sessao ? { ...sessao, atualizadaEm: Date.now() } : null;
  persistirSessaoLeitura(atualizada);
  set({ sessaoLeitura: atualizada, ...extras });
  return atualizada;
};

export const criarSessaoLeituraSlice = (set, get) => ({
  sessaoLeitura: restaurada.sessao,
  sessaoLeituraAntiga: restaurada.antiga,
  modoFocoAberto: false,
  trocaSessaoPendente: null,
  confirmarEncerrarSessao: false,
  painelSessao: lerPainelSessao(),
  somSessaoPermitido: ler(CHAVE_SOM_SESSAO) === "1",
  eventoSessaoFinalizado: null,

  iniciarSessaoLeitura: (obra) => {
    if (!obra?.id) return false;
    const atual = get().sessaoLeitura;
    if (atual && atual.obraId !== obra.id) {
      set({ trocaSessaoPendente: obra });
      return false;
    }
    const sessao = atual || criarSessaoLeitura(obra.id, Date.now(), get().user?.id);
    gravarSessao(set, sessao, {
      modoFocoAberto: true,
      sessaoLeituraAntiga: false,
      trocaSessaoPendente: null,
    });
    return true;
  },

  confirmarTrocaSessao: () => {
    const obra = get().trocaSessaoPendente;
    if (!obra?.id) return;
    gravarSessao(set, criarSessaoLeitura(obra.id, Date.now(), get().user?.id), {
      modoFocoAberto: true,
      trocaSessaoPendente: null,
      sessaoLeituraAntiga: false,
    });
  },

  cancelarTrocaSessao: () => set({ trocaSessaoPendente: null }),
  abrirModoFoco: () => get().sessaoLeitura && set({ modoFocoAberto: true }),
  fecharModoFoco: () => set({ modoFocoAberto: false }),
  pedirEncerrarSessao: () => set({ confirmarEncerrarSessao: true }),
  cancelarEncerrarSessao: () => set({ confirmarEncerrarSessao: false }),
  encerrarSessaoLeitura: () =>
    gravarSessao(set, null, {
      modoFocoAberto: false,
      confirmarEncerrarSessao: false,
      sessaoLeituraAntiga: false,
      trocaSessaoPendente: null,
    }),

  aceitarSessaoAntiga: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) gravarSessao(set, sessao, { sessaoLeituraAntiga: false });
  },

  alternarPausaSessao: () => {
    const sessao = get().sessaoLeitura;
    if (!sessao || sessao.estado === "intervalo") return;
    const pausando = sessao.estado === "lendo";
    gravarSessao(set, {
      ...sessao,
      estado: pausando ? "pausado" : "lendo",
      limiteLeitura: pausando
        ? pausarTimer(sessao.limiteLeitura)
        : retomarTimer(sessao.limiteLeitura),
    });
  },

  iniciarLimiteLeitura: (minutos) => {
    const sessao = get().sessaoLeitura;
    const timer = criarTimer(minutos);
    if (!sessao || !timer) return false;
    gravarSessao(set, { ...sessao, estado: "lendo", limiteLeitura: timer });
    return true;
  },
  pausarLimiteLeitura: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) gravarSessao(set, { ...sessao, limiteLeitura: pausarTimer(sessao.limiteLeitura) });
  },
  retomarLimiteLeitura: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) gravarSessao(set, { ...sessao, limiteLeitura: retomarTimer(sessao.limiteLeitura) });
  },
  cancelarLimiteLeitura: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) gravarSessao(set, { ...sessao, limiteLeitura: cancelarTimer(sessao.limiteLeitura) });
  },
  acrescentarLimiteLeitura: (minutos) => {
    const sessao = get().sessaoLeitura;
    if (sessao) {
      gravarSessao(set, {
        ...sessao,
        limiteLeitura: acrescentarAoTimer(sessao.limiteLeitura, minutos),
      });
    }
  },

  iniciarCronometroPausa: (minutos) => {
    const sessao = get().sessaoLeitura;
    const timer = criarTimer(minutos);
    if (!sessao || !timer) return false;
    gravarSessao(set, {
      ...sessao,
      estado: "intervalo",
      limiteLeitura: pausarTimer(sessao.limiteLeitura),
      cronometroPausa: timer,
    });
    return true;
  },
  pausarCronometroPausa: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) {
      gravarSessao(set, { ...sessao, cronometroPausa: pausarTimer(sessao.cronometroPausa) });
    }
  },
  retomarCronometroPausa: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) {
      gravarSessao(set, { ...sessao, cronometroPausa: retomarTimer(sessao.cronometroPausa) });
    }
  },
  cancelarCronometroPausa: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) {
      gravarSessao(set, {
        ...sessao,
        estado: "pausado",
        cronometroPausa: cancelarTimer(sessao.cronometroPausa),
      });
    }
  },
  acrescentarCronometroPausa: (minutos) => {
    const sessao = get().sessaoLeitura;
    if (sessao) {
      gravarSessao(set, {
        ...sessao,
        cronometroPausa: acrescentarAoTimer(sessao.cronometroPausa, minutos),
      });
    }
  },
  voltarParaLeitura: () => {
    const sessao = get().sessaoLeitura;
    if (!sessao) return;
    gravarSessao(set, {
      ...sessao,
      estado: "lendo",
      limiteLeitura: retomarTimer(sessao.limiteLeitura),
      cronometroPausa:
        sessao.cronometroPausa.estado === "em_andamento" ||
        sessao.cronometroPausa.estado === "pausado"
          ? cancelarTimer(sessao.cronometroPausa)
          : sessao.cronometroPausa,
    });
  },

  reconciliarCronometrosSessao: (agora = Date.now()) => {
    const sessao = get().sessaoLeitura;
    if (!sessao || get().sessaoLeituraAntiga) return;
    const limite = reconciliarTimer(sessao.limiteLeitura, agora);
    const pausa = reconciliarTimer(sessao.cronometroPausa, agora);
    const limiteTerminou =
      sessao.limiteLeitura.estado === "em_andamento" && limite.estado === "finalizado";
    const pausaTerminou =
      sessao.cronometroPausa.estado === "em_andamento" && pausa.estado === "finalizado";
    if (!limiteTerminou && !pausaTerminou) return;

    gravarSessao(
      set,
      {
        ...sessao,
        estado: pausaTerminou ? "pausado" : sessao.estado,
        limiteLeitura: limite,
        cronometroPausa: pausa,
      },
      { eventoSessaoFinalizado: pausaTerminou ? "pausa" : "leitura" }
    );
    get().mostrarToast(
      pausaTerminou
        ? "A pausa terminou — volte quando estiver pronto."
        : "Seu tempo de leitura terminou — você pode continuar ou fazer uma pausa."
    );
  },
  limparEventoSessao: () => set({ eventoSessaoFinalizado: null }),

  atualizarPainelSessao: (mudanca) => {
    const painel = { ...get().painelSessao, ...mudanca };
    persistirPainelSessao(painel);
    set({ painelSessao: painel });
  },
  alternarSomSessao: () => {
    const valor = !get().somSessaoPermitido;
    escrever(CHAVE_SOM_SESSAO, valor ? "1" : "0");
    set({ somSessaoPermitido: valor });
  },
});
