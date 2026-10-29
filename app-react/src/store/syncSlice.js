// ---------- Fatia: sincronização offline ----------
// A fila de escritas que esperam a internet. Toda gravação passa por
// aqui antes do Supabase: sem rede — ou com a obra ainda sem id real —
// a operação entra na fila em vez de se perder.
//
// A ENTREGA É AT-LEAST-ONCE, e isso tem consequência
// Uma escrita que chega ao banco mas cuja resposta se perde é reenviada.
// Sem chave de idempotência, reenviar um insert criava uma SEGUNDA obra.
// Quem resolve é `lib/fila.js` (o id temporário carrega um UUID que vira
// o id real, e o 23505 do reenvio é lido como "já entrou"), não esta
// fatia — aqui só se guarda o resultado.
//
// `sairComSeguranca`, que está no authSlice, chama `sincronizar` daqui
// antes de deixar a pessoa sair: alteração feita offline não pode ir
// parar na próxima conta nem sumir.

import * as estanteService from "../services/estanteService";
import { registrarLeituraNoBanco } from "../services/statsService";
import { publicarAtividades } from "../services/feedService";
import { trocarVarias } from "../lib/obras";
import { guardaDeConta } from "../lib/conta";
import {
  estaOffline,
  filaAdd,
  filaConta,
  filaEnviar,
  filaPresas,
  filaLiberarPresas,
  filaDescartarPresas,
  filaTamanho,
  filaProximoEnvio,
} from "../lib/fila";

export const criarSyncSlice = (set, get) => ({
  // --- fila offline (vai para syncSlice) ---
  pendentes: filaTamanho(),
  proximoEnvio: null,
  revisaoFila: 0,
  atualizarFila: () =>
    set({
      pendentes: filaTamanho(),
      proximoEnvio: filaProximoEnvio(),
      presasNaFila: filaPresas(),
    }),
  presasNaFila: 0,

  // Devolve as recusadas ao ciclo de envio (uma correção no banco pode
  // ter resolvido) ou as descarta, e a estante volta a ser a do servidor.
  tentarPresasDeNovo: () => {
    filaLiberarPresas();
    get().atualizarFila();
    set((s) => ({ revisaoFila: s.revisaoFila + 1 }));
    get().sincronizar();
  },
  descartarPresas: async () => {
    filaDescartarPresas();
    get().atualizarFila();
    await get().carregarObras();
  },

  // ---------- a gravação local pode simplesmente não acontecer ----------
  // Com a cota estourada ou o armazenamento bloqueado, a fila vive só no
  // espelho de memória do `armazenamento.js`: a sessão segue normal e
  // tudo some quando a aba fecha. O app dizia "salvo offline" do mesmo
  // jeito.
  //
  // Isto guarda se a última gravação PERSISTIU, e serve para avisar uma
  // vez — e não a cada capítulo marcado, que viraria ruído.
  persistenciaLocalOk: true,

  // ---------- de quem é esta operação, perguntado na hora ----------
  // O `setUser` já aponta a fila para a conta certa quando a sessão
  // muda, e é ele quem manda. Mas quem escreve é ESTA função, e ela tem
  // a verdade à mão: `get().user`. Reafirmar aqui custa uma atribuição e
  // fecha a única forma de a fila agir com um dono velho — um caminho
  // que chegue ao estado sem passar pelo `setUser`.
  //
  // Sem isto, `filaAdd` lança "fila sem conta ativa" — o que é a direção
  // segura (melhor recusar que gravar sem dono), mas seria uma escrita
  // perdida por um detalhe de quem montou o estado.
  // Devolve se a operação FICOU guardada. Hoje o único jeito de não
  // ficar é não haver conta (ver `filaAdd`); quem quiser reagir a isso
  // tem a resposta, e quem pediu silêncio — o `publicarNoFeed` — segue
  // ignorando, que é o contrato dele.
  enfileirar: (op, dono = get().user?.id || null) => {
    filaConta(get().user?.id || null);
    const guardou = filaAdd(op, dono) !== false;
    if (dono !== (get().user?.id || null)) return guardou;
    get().atualizarFila();
    // O mesmo prazo (inclusive 0) pode representar outra intenção. Só
    // enfileirar rearma: concluir sem progresso não deve criar polling.
    set((s) => ({ revisaoFila: s.revisaoFila + 1 }));

    // ---------- avisa na virada, e não a cada vez ----------
    // Marcar capítulo enfileira a cada toque; um aviso por operação
    // viraria uma fila de toasts. O que interessa é a MUDANÇA de estado:
    // parou de persistir agora, ou voltou a persistir.
    //
    // E o aviso não diz "salvo offline" ao contrário: diz o que é
    // verdade — a alteração vale até a aba fechar.
    if (guardou !== get().persistenciaLocalOk) {
      set({ persistenciaLocalOk: guardou });
      if (!guardou) {
        get().mostrarToast(
          "Sem espaço para guardar neste aparelho: suas alterações valem só até fechar a aba."
        );
      }
    }
    return guardou;
  },

  sincronizar: async ({ silencioso = false } = {}) => {
    const { user, pendentes } = get();
    if (!user || estaOffline() || !pendentes) return;
    // Mesma razão do `enfileirar`: quem envia confirma de quem é a fila
    // no instante do envio, e não no instante em que a sessão mudou.
    filaConta(user.id);
    const minha = guardaDeConta(get);

    const { enviados, remapeados } = await filaEnviar({
      criar: estanteService.criarObra,
      atualizar: estanteService.atualizarObra,
      remover: estanteService.removerObra,
      // o quarto tipo: a leitura que não coube quando não havia rede.
      // Vai com o carimbo de QUANDO aconteceu, não de agora.
      leitura: registrarLeituraNoBanco,
      // o quinto: o evento de feed que não coube. Também com o carimbo
      // do momento — sem ele, o que você terminou na sexta apareceria
      // no feed dos amigos como se fosse de segunda.
      atividade: (ev) => publicarAtividades([ev]),
    });

    if (!minha()) return;
    if (Object.keys(remapeados).length) {
      // `remapeados` já é id-antigo -> id-novo, que é exatamente a forma
      // que `trocarVarias` espera, só que o valor é o id cru
      const paraId = {};
      for (const antigo in remapeados) paraId[antigo] = { id: remapeados[antigo] };
      const temporarias = new Set(
        get()
          .obras.filter((o) => paraId[o.id])
          .map((o) => paraId[o.id].id)
      );
      // Se o Realtime trouxe a mesma linha durante o envio, conserva a
      // cópia local pendente e remapeia uma única ocorrência.
      const unicas = get().obras.filter((o) => !temporarias.has(o.id));
      get().definirObras(trocarVarias(unicas, paraId));
    }
    get().atualizarFila();

    if (enviados && !silencioso) {
      get().mostrarToast(
        enviados === 1
          ? "Sincronizado: 1 alteração enviada."
          : `Sincronizado: ${enviados} alterações enviadas.`
      );
    }
  },
});
