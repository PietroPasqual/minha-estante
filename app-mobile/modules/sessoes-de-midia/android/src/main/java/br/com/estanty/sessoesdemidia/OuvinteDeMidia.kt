package br.com.estanty.sessoesdemidia

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

// O serviço vazio de propósito. O Android só deixa um app ler as sessões de
// mídia dos outros (MediaSessionManager.getActiveSessions) se ele tiver um
// NotificationListenerService com o acesso concedido pela pessoa. As
// notificações em si não são lidas, guardadas nem repassadas: os dois
// métodos abaixo existem só para deixar isso explícito no código.
class OuvinteDeMidia : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) = Unit

  override fun onNotificationRemoved(sbn: StatusBarNotification?) = Unit
}
