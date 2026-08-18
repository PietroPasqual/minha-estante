import { create } from "zustand";
import { criarAuthSlice } from "./authSlice";
import { criarColecoesSlice } from "./colecoesSlice";
import { criarEstanteSlice } from "./estanteSlice";
import { criarPastasSlice } from "./pastasSlice";
import { criarSessaoLeituraSlice } from "./sessaoLeituraSlice";
import { criarSocialSlice } from "./socialSlice";
import { criarSyncSlice } from "./syncSlice";
import { criarUiSlice } from "./uiSlice";

// ---------- Estado global ----------
// Substitui as ~79 variáveis globais soltas do app antigo. Era um
// arquivo só, de 828 linhas, e virou cinco fatias mais esta composição.
// A sexta, `colecoes`, veio depois: coleção é estante, mas o
// estanteSlice já tem 766 linhas e é dívida anotada — pôr mais lá seria
// piorar de propósito o que está marcado para melhorar.
//
// ISTO CONTINUA SENDO O PONTO DE ENTRADA
// Todo componente e todo teste importam `useStore` daqui, e a API
// pública não mudou uma vírgula no fatiamento. Foi a condição para os
// cinco testes do contrato de performance passarem sem alteração
// nenhuma — lib/referencias.test.js, components/__tests__/memo.test.jsx,
// store/cache-vivo.test.jsx, store/sincronizar.test.jsx e
// store/reverter.test.jsx. Nenhum deles foi tocado.
//
// AS FATIAS SÃO ARQUIVOS, NÃO FRONTEIRAS
// Vale dizer em voz alta, porque a palavra "fatia" promete mais do que
// entrega: em Zustand, `get()` devolve o store INTEIRO. `mostrarToast`
// mora no uiSlice e é chamado 32 vezes pelas outras; `definirObras` mora
// no estanteSlice e é chamado por sincronização e social. Isso funciona
// e é intencional.
//
// O ganho é navegabilidade — achar onde uma coisa mora sem rolar 800
// linhas —, não desacoplamento. Quem procurar independência real entre
// as fatias não vai encontrar, e criá-la à força custaria um sistema de
// eventos entre elas para resolver um problema que não existe. Se um dia
// duas precisarem MESMO ser independentes, aí é caso de dois stores, não
// de disciplina dentro deste.
//
// A ORDEM NÃO IMPORTA hoje: nenhuma fatia define a mesma chave que
// outra. Se um dia duas definirem, a última vence em silêncio — por isso
// ficam em ordem alfabética, para o conflito aparecer na revisão em vez
// de depender de quem foi colado por último.
export const useStore = create((set, get) => ({
  ...criarAuthSlice(set, get),
  ...criarColecoesSlice(set, get),
  ...criarEstanteSlice(set, get),
  ...criarPastasSlice(set, get),
  ...criarSessaoLeituraSlice(set, get),
  ...criarSocialSlice(set, get),
  ...criarSyncSlice(set, get),
  ...criarUiSlice(set, get),
}));
