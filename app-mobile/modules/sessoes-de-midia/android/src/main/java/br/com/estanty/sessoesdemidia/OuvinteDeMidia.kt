package br.com.estanty.sessoesdemidia

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

// O Android só deixa um app ler as sessões de mídia dos outros
// (MediaSessionManager.getActiveSessions) se ele tiver um
// NotificationListenerService com o acesso concedido pela pessoa.
//
// Privacidade (ADR 0076): as notificações em si nunca são lidas, guardadas
// nem repassadas — onNotificationPosted e onNotificationRemoved permanecem
// vazios (= Unit). Quando o usuário ativa o acompanhamento em segundo plano,
// onListenerConnected liga o MonitorDeSessoes apenas para os pacotes de
// streaming permitidos.
class OuvinteDeMidia : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    MonitorDeSessoes.conectarOuvinte(applicationContext)
  }

  override fun onListenerDisconnected() {
    MonitorDeSessoes.desconectarOuvinte()
    super.onListenerDisconnected()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) = Unit

  override fun onNotificationRemoved(sbn: StatusBarNotification?) = Unit
}
