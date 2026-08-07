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
import { estaOffline, filaAdd, filaEnviar, filaTamanho } from "../lib/fila";

export const criarSyncSlice = (set, get) => ({
  // --- fila offline (vai para syncSlice) ---
  pendentes: filaTamanho(), // quantas escritas esperam a internet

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
      // o quarto tipo: a leitura que não coube quando não havia rede.
      // Vai com o carimbo de QUANDO aconteceu, não de agora.
      leitura: registrarLeituraNoBanco,
      // o quinto: o evento de feed que não coube. Também com o carimbo
      // do momento — sem ele, o que você terminou na sexta apareceria
      // no feed dos amigos como se fosse de segunda.
      atividade: (ev) => publicarAtividades([ev]),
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
      get().mostrarToast(
        enviados === 1
          ? "Sincronizado: 1 alteração enviada."
          : `Sincronizado: ${enviados} alterações enviadas.`
      );
    }
  },
});
