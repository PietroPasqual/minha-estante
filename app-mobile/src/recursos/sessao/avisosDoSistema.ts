import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { IDS_DOS_AVISOS, type PortaDeAvisos } from "@/recursos/sessao/avisos";
import { registrar } from "@/seguranca/logger";

// ---------- o adaptador do expo-notifications ----------
// Só notificação LOCAL: nada de token, nada de servidor. No Android o som é
// do canal, e não da notificação — por isso dois canais, um com e outro sem
// som, e a preferência escolhe o canal.
const CANAL_COM_SOM = "sessao-com-som";
const CANAL_SEM_SOM = "sessao-sem-som";

let canaisCriados: Promise<void> | null = null;

function criarCanais(): Promise<void> {
  if (Platform.OS !== "android") return Promise.resolve();
  canaisCriados ??= (async () => {
    await Notifications.setNotificationChannelAsync(CANAL_COM_SOM, {
      name: "Fim do cronômetro (com som)",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
    });
    await Notifications.setNotificationChannelAsync(CANAL_SEM_SOM, {
      name: "Fim do cronômetro (sem som)",
      importance: Notifications.AndroidImportance.HIGH,
      sound: null,
    });
  })();
  return canaisCriados;
}

// Com o app aberto, o aviso também aparece em cima da tela: quem está em
// outra aba do app precisa saber que a pausa terminou.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const avisosDoSistema: PortaDeAvisos = {
  async garantirPermissao() {
    try {
      const atual = await Notifications.getPermissionsAsync();
      if (atual.granted) return true;
      if (!atual.canAskAgain) return false;
      return (await Notifications.requestPermissionsAsync()).granted;
    } catch (erro) {
      registrar.aviso("não deu para pedir permissão de notificação", erro);
      return false;
    }
  },

  // Cancelar antes de agendar: o plano é a verdade inteira, e um aviso que
  // sobrasse de um cronômetro já pausado tocaria no meio da pausa.
  async aplicar(plano, comSom) {
    for (const id of IDS_DOS_AVISOS) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    }
    if (!plano.length) return;
    await criarCanais();
    for (const aviso of plano) {
      await Notifications.scheduleNotificationAsync({
        identifier: aviso.id,
        content: { title: aviso.titulo, body: aviso.corpo, sound: comSom ? "default" : false },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: aviso.quando,
          channelId: comSom ? CANAL_COM_SOM : CANAL_SEM_SOM,
        },
      });
    }
  },
};
