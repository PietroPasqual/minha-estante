package br.com.estanty.sessoesdemidia

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

// O Android só deixa um app ler as sessões de mídia dos outros
// (MediaSessionManager.getActiveSessions) se ele tiver um
// NotificationListenerService com o acesso concedido pela pessoa.
//
// Privacidade (ADR 0076): de todas as notificações, só a do PLAYER de um dos
// streamings permitidos (a que traz EXTRA_MEDIA_SESSION) é aberta, e dela só
// título, texto e subtexto — é onde a Netflix e o Crunchyroll costumam pôr o
// nome da série que a metadata da sessão não traz. Fica em memória, junto da
// sessão; nenhuma outra notificação é lida, guardada ou repassada. O filtro
// por pacote e por EXTRA_MEDIA_SESSION mora no MonitorDeSessoes.
class OuvinteDeMidia : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    MonitorDeSessoes.conectarOuvinte(applicationContext)
    // O player que já estava aberto antes de o serviço conectar.
    try {
      activeNotifications?.forEach {
        MonitorDeSessoes.aoPostarNotificacao(applicationContext, it.packageName, it.notification)
      }
    } catch (_: Exception) {
      // sem acesso ainda: chega pelo onNotificationPosted
    }
  }

  override fun onListenerDisconnected() {
    MonitorDeSessoes.desconectarOuvinte()
    super.onListenerDisconnected()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val n = sbn ?: return
    MonitorDeSessoes.aoPostarNotificacao(applicationContext, n.packageName, n.notification)
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?) {
    val n = sbn ?: return
    MonitorDeSessoes.aoRemoverNotificacao(n.packageName, n.notification)
  }
}
