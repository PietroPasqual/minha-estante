package br.com.estanty.sessoesdemidia

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// ---------- as sessões de mídia dos streamings (ADR 0076) ----------
// O módulo só ENTREGA o que o sistema publica, em bruto: quem interpreta
// série, temporada e episódio é o núcleo em TypeScript, que tem teste.
//
// Privacidade: o sistema devolve as sessões de TODOS os apps de mídia
// (música, podcast, vídeo). Este módulo descarta, aqui no nativo, toda
// sessão cujo pacote não esteja na lista que o JS passa. O que não é de
// streaming nunca chega ao JavaScript.
class SessoesDeMidiaModule : Module() {
  private val contexto: Context
    get() = requireNotNull(appContext.reactContext) { "sem contexto do app" }

  private val gerente: MediaSessionManager
    get() = contexto.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager

  private val ouvinte: ComponentName
    get() = ComponentName(contexto, OuvinteDeMidia::class.java)

  private val principal = Handler(Looper.getMainLooper())
  private var permitidos: Set<String> = emptySet()
  private val acompanhados = mutableMapOf<MediaController, MediaController.Callback>()
  private var aoTrocarSessoes: MediaSessionManager.OnActiveSessionsChangedListener? = null

  override fun definition() = ModuleDefinition {
    Name("SessoesDeMidia")

    Events("aoMudar")

    // A pessoa concedeu o acesso em Ajustes? Sem ele, ler() devolve vazio.
    Function("temAcesso") {
      temAcesso()
    }

    // Abre a tela do sistema onde se concede (ou tira) o acesso.
    Function("abrirAjustesDeAcesso") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      contexto.startActivity(intent)
    }

    // Uma leitura agora, só dos pacotes pedidos.
    Function("ler") { pacotes: List<String> ->
      ler(pacotes.toSet())
    }

    // Avisa o JS ("aoMudar") quando uma sessão dos pacotes pedidos troca de
    // estado, de metadata ou aparece/some. O aviso não leva dado: o JS lê de
    // novo com ler(), e assim só existe um caminho que entrega sessão.
    Function("observar") { pacotes: List<String> ->
      principal.post { observar(pacotes.toSet()) }
    }

    Function("pararDeObservar") {
      principal.post { pararDeObservar() }
    }

    OnDestroy {
      principal.post { pararDeObservar() }
    }
  }

  // A mesma leitura que o NotificationManagerCompat faz, sem trazer o
  // androidx.core só para isso: a lista de ouvintes ligados mora num ajuste
  // seguro, como "pacote/classe:pacote/classe".
  private fun temAcesso(): Boolean {
    val ligados = Settings.Secure.getString(contexto.contentResolver, "enabled_notification_listeners")
      ?: return false
    return ligados.split(':').any { ComponentName.unflattenFromString(it)?.packageName == contexto.packageName }
  }

  private fun controladores(pacotes: Set<String>): List<MediaController> {
    if (pacotes.isEmpty() || !temAcesso()) return emptyList()
    return try {
      gerente.getActiveSessions(ouvinte).filter { it.packageName in pacotes }
    } catch (_: SecurityException) {
      // O acesso foi tirado entre a checagem e a chamada.
      emptyList()
    }
  }

  private fun ler(pacotes: Set<String>): List<Map<String, Any?>> {
    val agora = SystemClock.elapsedRealtime()
    return controladores(pacotes).map { paraMapa(it, agora) }
  }

  private fun paraMapa(c: MediaController, agora: Long): Map<String, Any?> {
    val estado: PlaybackState? = c.playbackState
    return mapOf(
      "pacote" to c.packageName,
      "estado" to (estado?.state ?: PlaybackState.STATE_NONE),
      // Posição publicada no instante "atualizadoEm" (relógio desde o boot,
      // em ms). A posição de agora é derivada no núcleo, com "agora".
      "posicaoMs" to (estado?.position ?: PlaybackState.PLAYBACK_POSITION_UNKNOWN),
      "atualizadoEm" to (estado?.lastPositionUpdateTime ?: 0L),
      "velocidade" to (estado?.playbackSpeed?.toDouble() ?: 0.0),
      "agora" to agora,
      "metadata" to metadata(c.metadata),
    )
  }

  // Todas as chaves de texto e de número, com o nome que o Android dá
  // (android.media.metadata.TITLE, ...). Imagens e notas ficam de fora.
  private fun metadata(md: MediaMetadata?): Map<String, Any> {
    if (md == null) return emptyMap()
    val saida = mutableMapOf<String, Any>()
    for (chave in md.keySet()) {
      if (chave in CHAVES_NUMERICAS) {
        saida[chave] = md.getLong(chave).toDouble()
      } else if (chave !in CHAVES_DE_IMAGEM && chave !in CHAVES_DE_NOTA) {
        md.getText(chave)?.toString()?.let { saida[chave] = it }
      }
    }
    return saida
  }

  private fun observar(pacotes: Set<String>) {
    pararDeObservar()
    permitidos = pacotes
    if (pacotes.isEmpty() || !temAcesso()) return
    val ouvirTroca = MediaSessionManager.OnActiveSessionsChangedListener { lista ->
      acompanhar(lista.orEmpty())
      avisar()
    }
    try {
      gerente.addOnActiveSessionsChangedListener(ouvirTroca, ouvinte, principal)
      aoTrocarSessoes = ouvirTroca
      acompanhar(gerente.getActiveSessions(ouvinte))
    } catch (_: SecurityException) {
      pararDeObservar()
    }
  }

  private fun acompanhar(lista: List<MediaController>) {
    soltarControladores()
    for (c in lista) {
      if (c.packageName !in permitidos) continue
      val cb = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = avisar()

        override fun onMetadataChanged(metadata: MediaMetadata?) = avisar()

        override fun onSessionDestroyed() = avisar()
      }
      c.registerCallback(cb, principal)
      acompanhados[c] = cb
    }
  }

  private fun soltarControladores() {
    for ((c, cb) in acompanhados) c.unregisterCallback(cb)
    acompanhados.clear()
  }

  private fun pararDeObservar() {
    aoTrocarSessoes?.let { gerente.removeOnActiveSessionsChangedListener(it) }
    aoTrocarSessoes = null
    soltarControladores()
    permitidos = emptySet()
  }

  private fun avisar() {
    sendEvent("aoMudar", emptyMap<String, Any>())
  }

  private companion object {
    val CHAVES_NUMERICAS = setOf(
      MediaMetadata.METADATA_KEY_DURATION,
      MediaMetadata.METADATA_KEY_YEAR,
      MediaMetadata.METADATA_KEY_TRACK_NUMBER,
      MediaMetadata.METADATA_KEY_NUM_TRACKS,
      MediaMetadata.METADATA_KEY_DISC_NUMBER,
      MediaMetadata.METADATA_KEY_BT_FOLDER_TYPE,
    )
    val CHAVES_DE_IMAGEM = setOf(
      MediaMetadata.METADATA_KEY_ART,
      MediaMetadata.METADATA_KEY_ALBUM_ART,
      MediaMetadata.METADATA_KEY_DISPLAY_ICON,
    )
    val CHAVES_DE_NOTA = setOf(
      MediaMetadata.METADATA_KEY_RATING,
      MediaMetadata.METADATA_KEY_USER_RATING,
    )
  }
}
