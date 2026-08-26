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
import { estaOffline, filaAdd, filaConta, filaEnviar, filaTamanho } from "../lib/fila";

export const criarSyncSlice = (set, get) => ({
  // --- fila offline (vai para syncSlice) ---
  pendentes: filaTamanho(), // quantas escritas esperam a internet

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
  enfileirar: (op) => {
    filaConta(get().user?.id || null);
    const guardou = filaAdd(op) !== false;
    set({ pendentes: filaTamanho() });
    return guardou;
  },

  sincronizar: async () => {
    const { user, pendentes } = get();
    if (!user || estaOffline() || !pendentes) return;
    // Mesma razão do `enfileirar`: quem envia confirma de quem é a fila
    // no instante do envio, e não no instante em que a sessão mudou.
    filaConta(user.id);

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
