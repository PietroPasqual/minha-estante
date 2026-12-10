import { escrever, ler } from "../lib/armazenamento";
import {
  CHAVE_SOM_SESSAO,
  acrescentarAoTimer,
  cancelarTimer,
  criarSessaoLeitura,
  criarTimer,
  descontarAusencia,
  lerPainelSessao,
  metaSessaoValida,
  mudarEstadoDaSessao,
  pausarTimer,
  pendurarObra,
  persistirPainelSessao,
  persistirSessaoLeitura,
  reconciliarTimer,
  restaurarSessaoLeitura,
  retomarTimer,
} from "../lib/sessaoLeitura";

// ---------- a sessão é lida ANTES de a loja existir ----------
// No import, e não dentro de uma ação. É o que permite o app já nascer
// sabendo que há sessão: o `App.jsx` decide renderizar o pedaço adiado
// da sessão a partir deste valor, e um `useEffect` chegaria tarde
// demais — a tela piscaria sem painel e depois com ele.
//
// O preço é que a leitura acontece uma vez por carregamento do módulo, e
// não por conta. Quem cuida da conta é a guarda no
// `SessaoLeituraGlobal`, que encerra sessão de outro dono; aqui não dá
// para saber quem está logado, porque a fatia de auth ainda não montou.
const restaurada = restaurarSessaoLeitura();

// Toda mudança passa por aqui, e por isso `atualizadaEm` é escrito num
// lugar só. Ele é o que mede a idade da sessão na volta (ver
// SESSAO_ANTIGA_MS), então uma ação que esquecesse de atualizá-lo faria
// uma sessão em uso ser tratada como abandonada.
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
  // O limite de LEITURA terminou: o Modo Foco pergunta onde a pessoa
  // parou (ver EncerrarSessao em SessaoLeituraGlobal.jsx).
  perguntaFimDoTempo: false,
  escolhaFocoAberta: false,

  // ---------- o Modo Foco deixou de morar dentro de uma obra ----------
  // Ele só existia no card: para focar era preciso ACHAR a obra na
  // estante, abrir o card e descer até o botão — e, com uma sessão já
  // correndo, não havia caminho nenhum para voltar a ela sem procurar a
  // mesma obra de novo. Pedido do dono: "deixar a opção de Modo Foco
  // como algo universal, sem ser em uma obra só".
  //
  // A porta é uma só e responde à situação: com sessão aberta, volta
  // para ela; sem sessão, pergunta o que você vai ler. Quem chama são o
  // botão ao lado do Guia (celular) e o rail (PC) — o card continua
  // valendo, porque lá o "Modo Foco" já sabe a obra e não precisa
  // perguntar nada.
  abrirFoco: () => {
    if (get().sessaoLeitura) return set({ modoFocoAberto: true });
    // ---------- e ela começa SEM obra ----------
    // A primeira versão abria uma lista perguntando "o que você vai
    // ler?". O dono cortou a pergunta: "não precisa colocar uma obra em
    // si, pode ser só o timer com o tempo". E ele está certo sobre o
    // gesto — quem toca no foco quer o cronômetro correndo AGORA, não
    // uma escolha antes.
    //
    // A obra continua podendo entrar, e é um botão de dentro do foco
    // (`escolhaFocoAberta`, que a lista ainda usa). O que mudou é a
    // ordem: primeiro o tempo, depois — se você quiser — a obra.
    gravarSessao(set, criarSessaoLeitura(null, Date.now(), get().user?.id), {
      modoFocoAberto: true,
      sessaoLeituraAntiga: false,
      trocaSessaoPendente: null,
    });
  },
  abrirEscolhaFoco: () => set({ escolhaFocoAberta: true }),
  fecharEscolhaFoco: () => set({ escolhaFocoAberta: false }),

  // ---------- pendurar (ou trocar) a obra da sessão em andamento ----------
  // O `iniciarSessaoLeitura` não serve aqui: ele PERGUNTA antes de
  // trocar, porque lá a troca vem de outro card e apagaria uma sessão
  // que a pessoa talvez não lembrasse de ter. Aqui é o contrário — é a
  // pessoa dentro do foco dizendo qual é a obra —, e perguntar seria
  // pedir confirmação do que ela acabou de escolher.
  //
  // O cronômetro NÃO reinicia: o tempo que já correu é dela, e a obra é
  // uma etiqueta que chega depois.
  definirObraDaSessao: (obra) => {
    const sessao = get().sessaoLeitura;
    if (!sessao || !obra?.id) return;
    gravarSessao(set, pendurarObra(sessao, obra), { escolhaFocoAberta: false });
  },

  // ---------- uma sessão por vez, e a troca é uma pergunta ----------
  // Duas sessões ao mesmo tempo dariam dois painéis, dois cronômetros e
  // nenhuma resposta para "quanto tempo eu li". Iniciar sobre uma sessão
  // de OUTRA obra não substitui em silêncio: guarda a obra pretendida em
  // `trocaSessaoPendente` e devolve `false`, e quem confirma é a pessoa.
  //
  // Iniciar sobre a MESMA obra não pergunta nada — é só reabrir o foco
  // de onde se parou, e perguntar ali seria ruído.
  iniciarSessaoLeitura: (obra) => {
    if (!obra?.id) return false;
    const atual = get().sessaoLeitura;
    if (atual && atual.obraId !== obra.id) {
      set({ trocaSessaoPendente: obra });
      return false;
    }
    const sessao =
      atual || pendurarObra(criarSessaoLeitura(obra.id, Date.now(), get().user?.id), obra);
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
    gravarSessao(set, pendurarObra(criarSessaoLeitura(obra.id, Date.now(), get().user?.id), obra), {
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
      perguntaFimDoTempo: false,
    }),

  // "Retomar" a sessão de ontem continua de onde ela parou: o tempo em
  // que ninguém mexeu nela não entra no relógio (ver `descontarAusencia`).
  aceitarSessaoAntiga: () => {
    const sessao = get().sessaoLeitura;
    if (sessao) {
      gravarSessao(set, descontarAusencia(sessao, Date.now()), { sessaoLeituraAntiga: false });
    }
  },

  // ---------- toda troca de estado passa por `mudarEstadoDaSessao` ----------
  // É ela que abre e fecha a pausa do relógio da sessão (ver
  // `decorridoDaSessao`). Escrever `estado:` à mão numa ação nova deixaria
  // o relógio correndo com a sessão pausada, ou parado com ela lendo.
  alternarPausaSessao: () => {
    const sessao = get().sessaoLeitura;
    if (!sessao || sessao.estado === "intervalo") return;
    const pausando = sessao.estado === "lendo";
    const agora = Date.now();
    gravarSessao(set, {
      ...mudarEstadoDaSessao(sessao, pausando ? "pausado" : "lendo", agora),
      limiteLeitura: pausando
        ? pausarTimer(sessao.limiteLeitura, agora)
        : retomarTimer(sessao.limiteLeitura, agora),
    });
  },

  iniciarLimiteLeitura: (minutos) => {
    const sessao = get().sessaoLeitura;
    const agora = Date.now();
    const timer = criarTimer(minutos, agora);
    if (!sessao || !timer) return false;
    gravarSessao(set, { ...mudarEstadoDaSessao(sessao, "lendo", agora), limiteLeitura: timer });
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
    if (sessao)
      gravarSessao(set, { ...sessao, limiteLeitura: cancelarTimer(sessao.limiteLeitura) });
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
    const agora = Date.now();
    const timer = criarTimer(minutos, agora);
    if (!sessao || !timer) return false;
    gravarSessao(set, {
      ...mudarEstadoDaSessao(sessao, "intervalo", agora),
      limiteLeitura: pausarTimer(sessao.limiteLeitura, agora),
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
        ...mudarEstadoDaSessao(sessao, "pausado", Date.now()),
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
    const agora = Date.now();
    gravarSessao(set, {
      ...mudarEstadoDaSessao(sessao, "lendo", agora),
      limiteLeitura: retomarTimer(sessao.limiteLeitura, agora),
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
        ...mudarEstadoDaSessao(sessao, pausaTerminou ? "pausado" : sessao.estado, agora),
        limiteLeitura: limite,
        cronometroPausa: pausa,
      },
      {
        eventoSessaoFinalizado: pausaTerminou ? "pausa" : "leitura",
        ...(pausaTerminou ? {} : { perguntaFimDoTempo: true }),
      }
    );
    get().mostrarToast(
      pausaTerminou
        ? "A pausa terminou — volte quando estiver pronto."
        : "Seu tempo de leitura terminou — você pode continuar ou fazer uma pausa."
    );
  },
  limparEventoSessao: () => set({ eventoSessaoFinalizado: null }),

  // ---------- a meta rápida da sessão ----------
  // "+5 nesta sessão": um alvo pequeno, só desta sessão e só deste
  // aparelho — ele mora na sessão, e não no banco, de propósito. É um
  // empurrão para o agora, e não um compromisso que mereça sincronizar.
  // `null` tira a meta; um valor que não é meta (zero, negativo, texto)
  // não muda nada e devolve `false`.
  definirMetaSessao: (meta) => {
    const sessao = get().sessaoLeitura;
    const valor = metaSessaoValida(meta);
    if (!sessao || (meta !== null && valor === null)) return false;
    gravarSessao(set, { ...sessao, metaSessao: valor });
    return true;
  },
  fecharPerguntaFimDoTempo: () => set({ perguntaFimDoTempo: false }),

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
