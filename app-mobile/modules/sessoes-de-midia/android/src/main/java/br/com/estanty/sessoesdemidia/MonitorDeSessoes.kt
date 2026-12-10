package br.com.estanty.sessoesdemidia

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

// ---------- controlador compartilhado das sessões de mídia (ADR 0076) ----------
// Centraliza o OnActiveSessionsChangedListener e os MediaController.Callback
// para servir tanto a interface JS (quando o app está aberto) quanto o
// OuvinteDeMidia em segundo plano (quando o usuário optou por ativar).
//
// Privacidade: continua filtrando exclusivamente pelos pacotes de streaming
// definidos no núcleo (PACOTES). Música, podcast e outros apps são descartados
// aqui antes de qualquer leitura de metadata ou gravação.
internal object MonitorDeSessoes {
  private const val PREFS = "estanty_sessoes_de_midia"
  private const val CHAVE_BG_ATIVO = "background_ativo"
  private const val CHAVE_PACOTES = "pacotes_permitidos"
  private const val CHAVE_FILA_VISTOS = "fila_vistos"
  private const val CANAL_NOTIFICACAO = "assistindo-concluido"
  private const val LIMITE_FILA = 50

  private const val FRACAO_EPISODIO = 0.80
  private const val FRACAO_FILME = 0.88
  private const val ASSISTIDO_MINIMO = 0.25
  private const val DURACAO_FILME_LONGO_MS = 75L * 60_000L

  private val CHAVES_NUMERICAS = setOf(
    MediaMetadata.METADATA_KEY_DURATION,
    MediaMetadata.METADATA_KEY_YEAR,
    MediaMetadata.METADATA_KEY_TRACK_NUMBER,
    MediaMetadata.METADATA_KEY_NUM_TRACKS,
    MediaMetadata.METADATA_KEY_DISC_NUMBER,
    MediaMetadata.METADATA_KEY_BT_FOLDER_TYPE,
  )
  private val CHAVES_DE_IMAGEM = setOf(
    MediaMetadata.METADATA_KEY_ART,
    MediaMetadata.METADATA_KEY_ALBUM_ART,
    MediaMetadata.METADATA_KEY_DISPLAY_ICON,
  )
  private val CHAVES_DE_NOTA = setOf(
    MediaMetadata.METADATA_KEY_RATING,
    MediaMetadata.METADATA_KEY_USER_RATING,
  )

  private data class AcompanhadoBg(
    val chave: String,
    val posicaoMs: Long,
    val instanteMono: Long,
    val tocando: Boolean,
    val velocidade: Double,
    val assistidoMs: Long,
    val contado: Boolean,
    val duracaoMs: Long,
    val snapshot: Map<String, Any?>,
  )

  // Prefixo das chaves que o próprio módulo junta à metadata: o que a sessão
  // publica FORA da MediaMetadata (título da fila, extras) e o que o player
  // do streaming mostra na notificação dele. A Netflix e o Crunchyroll não
  // põem a série na metadata; estas são as outras portas onde ela costuma ir.
  private const val PREFIXO = "estanty."
  private const val MAX_TEXTO = 200
  private const val MAX_EXTRAS = 12
  // Só as chaves de extras cujo nome fala de série/programa: o resto do
  // Bundle (ids, flags, URLs) não interessa e não sai do nativo.
  private val EXTRA_DE_SERIE = Regex("(?i)(show|series|serie|program|programa|grandparent|parent_?title)")

  private data class NotificacaoDeMidia(
    val titulo: String?,
    val texto: String?,
    val subtexto: String?,
  )

  // A última notificação de PLAYER (com EXTRA_MEDIA_SESSION) de cada
  // streaming permitido. Só em memória: nunca é gravada nem enviada sozinha.
  private val notificacoesDeMidia = mutableMapOf<String, NotificacaoDeMidia>()

  private val principal = Handler(Looper.getMainLooper())
  private var contextoApp: Context? = null
  private var ouvinteJs: (() -> Unit)? = null
  private var pacotesJs: Set<String> = emptySet()
  private var ouvinteServicoConectado = false

  private val acompanhados = mutableMapOf<MediaController, MediaController.Callback>()
  private var aoTrocarSessoes: MediaSessionManager.OnActiveSessionsChangedListener? = null
  private val estadoBg = mutableMapOf<String, AcompanhadoBg>()
  private val agendados = mutableMapOf<String, Runnable>()

  fun temAcesso(contexto: Context): Boolean {
    val ligados =
      Settings.Secure.getString(contexto.contentResolver, "enabled_notification_listeners")
        ?: return false
    return ligados.split(':').any {
      ComponentName.unflattenFromString(it)?.packageName == contexto.packageName
    }
  }

  fun segundoPlanoAtivo(contexto: Context): Boolean =
    prefs(contexto).getBoolean(CHAVE_BG_ATIVO, false)

  fun configurarSegundoPlano(contexto: Context, ativado: Boolean, pacotes: Set<String>) {
    val app = contexto.applicationContext
    contextoApp = app
    prefs(app).edit()
      .putBoolean(CHAVE_BG_ATIVO, ativado)
      .putStringSet(CHAVE_PACOTES, pacotes)
      .apply()
    principal.post { atualizarInscricao(app) }
  }

  fun ler(contexto: Context, pacotes: Set<String>): List<Map<String, Any?>> {
    val agora = SystemClock.elapsedRealtime()
    return controladores(contexto, pacotes).map { paraMapa(it, agora) }
  }

  fun observarPeloJs(contexto: Context, pacotes: Set<String>, aoMudar: () -> Unit) {
    val app = contexto.applicationContext
    contextoApp = app
    principal.post {
      pacotesJs = pacotes
      ouvinteJs = aoMudar
      if (pacotes.isNotEmpty()) {
        prefs(app).edit().putStringSet(CHAVE_PACOTES, pacotes).apply()
      }
      atualizarInscricao(app)
    }
  }

  fun pararDeObservarPeloJs(contexto: Context) {
    val app = contexto.applicationContext
    principal.post {
      ouvinteJs = null
      pacotesJs = emptySet()
      atualizarInscricao(app)
    }
  }

  fun conectarOuvinte(contexto: Context) {
    val app = contexto.applicationContext
    contextoApp = app
    principal.post {
      ouvinteServicoConectado = true
      atualizarInscricao(app)
    }
  }

  fun desconectarOuvinte() {
    principal.post {
      ouvinteServicoConectado = false
      val app = contextoApp
      if (app != null) atualizarInscricao(app) else soltarTudo()
    }
  }

  // Chamado pelo OuvinteDeMidia. Descarta, aqui, toda notificação que não
  // seja a do player de um dos streamings permitidos: as outras nem são
  // abertas. Da do player, só título, texto e subtexto.
  fun aoPostarNotificacao(contexto: Context, pacote: String, notificacao: Notification?) {
    val app = contexto.applicationContext
    contextoApp = app
    principal.post {
      if (pacote !in pacotesAtivos(app)) return@post
      val extras = notificacao?.extras ?: return@post
      if (!extras.containsKey(Notification.EXTRA_MEDIA_SESSION)) return@post
      val nova = NotificacaoDeMidia(
        titulo = limpar(extras.getCharSequence(Notification.EXTRA_TITLE)),
        texto = limpar(extras.getCharSequence(Notification.EXTRA_TEXT)),
        subtexto = limpar(extras.getCharSequence(Notification.EXTRA_SUB_TEXT)),
      )
      if (notificacoesDeMidia[pacote] == nova) return@post
      notificacoesDeMidia[pacote] = nova
      if (acompanhados.keys.any { it.packageName == pacote }) aoEvento(app)
    }
  }

  fun aoRemoverNotificacao(pacote: String, notificacao: Notification?) {
    principal.post {
      val extras = notificacao?.extras ?: return@post
      if (!extras.containsKey(Notification.EXTRA_MEDIA_SESSION)) return@post
      notificacoesDeMidia.remove(pacote)
    }
  }

  fun drenarVistosEmSegundoPlano(contexto: Context): List<Map<String, Any?>> {
    val p = prefs(contexto.applicationContext)
    val bruto = p.getString(CHAVE_FILA_VISTOS, null) ?: return emptyList()
    p.edit().remove(CHAVE_FILA_VISTOS).apply()
    val saida = mutableListOf<Map<String, Any?>>()
    try {
      val arr = JSONArray(bruto)
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val sessaoJson = obj.optJSONObject("sessao") ?: continue
        saida.add(
          mapOf(
            "sessao" to jsonParaSessao(sessaoJson),
            "assistidoMs" to obj.optLong("assistidoMs", 0L).toDouble(),
            "contadoEm" to obj.optLong("contadoEm", System.currentTimeMillis()).toDouble(),
          )
        )
      }
    } catch (_: Exception) {
      return emptyList()
    }
    return saida
  }

  private fun prefs(contexto: Context) =
    contexto.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun gerente(contexto: Context): MediaSessionManager =
    contexto.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager

  private fun ouvinte(contexto: Context): ComponentName =
    ComponentName(contexto, OuvinteDeMidia::class.java)

  private fun pacotesAtivos(contexto: Context): Set<String> {
    if (pacotesJs.isNotEmpty()) return pacotesJs
    return prefs(contexto).getStringSet(CHAVE_PACOTES, emptySet())?.toSet() ?: emptySet()
  }

  private fun deveMonitorar(contexto: Context): Boolean {
    val precisaJs = ouvinteJs != null && pacotesJs.isNotEmpty()
    val precisaBg = ouvinteServicoConectado && segundoPlanoAtivo(contexto)
    return (precisaJs || precisaBg) && temAcesso(contexto) && pacotesAtivos(contexto).isNotEmpty()
  }

  private fun atualizarInscricao(contexto: Context) {
    soltarInscricao()
    if (!deveMonitorar(contexto)) {
      cancelarAgendamentos()
      estadoBg.clear()
      return
    }
    val ouvirTroca = MediaSessionManager.OnActiveSessionsChangedListener { lista ->
      acompanhar(contexto, lista.orEmpty())
      aoEvento(contexto)
    }
    try {
      val g = gerente(contexto)
      val comp = ouvinte(contexto)
      g.addOnActiveSessionsChangedListener(ouvirTroca, comp, principal)
      aoTrocarSessoes = ouvirTroca
      acompanhar(contexto, g.getActiveSessions(comp))
      if (ouvinteJs == null && segundoPlanoAtivo(contexto)) {
        processarSegundoPlano(contexto)
      }
    } catch (_: SecurityException) {
      soltarTudo()
    }
  }

  private fun acompanhar(contexto: Context, lista: List<MediaController>) {
    soltarControladores()
    val permitidos = pacotesAtivos(contexto)
    for (c in lista) {
      if (c.packageName !in permitidos) continue
      val cb = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = aoEvento(contexto)

        override fun onMetadataChanged(metadata: MediaMetadata?) = aoEvento(contexto)

        override fun onSessionDestroyed() = aoEvento(contexto)
      }
      c.registerCallback(cb, principal)
      acompanhados[c] = cb
    }
  }

  private fun aoEvento(contexto: Context) {
    val cbJs = ouvinteJs
    if (cbJs != null) {
      // JS está ativo e acompanhando diretamente; limpa estado paralelo de background.
      cancelarAgendamentos()
      estadoBg.clear()
      cbJs.invoke()
      return
    }
    if (segundoPlanoAtivo(contexto)) {
      processarSegundoPlano(contexto)
    }
  }

  private fun processarSegundoPlano(contexto: Context) {
    val pacotes = pacotesAtivos(contexto)
    val agoraMono = SystemClock.elapsedRealtime()
    val sessoes = controladores(contexto, pacotes).map { paraMapa(it, agoraMono) }
    val vistosAgora = mutableSetOf<String>()

    for (s in sessoes) {
      val pacote = s["pacote"] as? String ?: continue
      val duracaoMs = duracaoDe(s)
      val chave = chaveDe(pacote, s)
      if (duracaoMs <= 0L || chave == null) continue

      vistosAgora.add(pacote)
      val estadoCodigo = (s["estado"] as? Number)?.toInt() ?: PlaybackState.STATE_NONE
      val tocando = estadoCodigo == PlaybackState.STATE_PLAYING
      val velBruta = (s["velocidade"] as? Number)?.toDouble() ?: 1.0
      val vel = if (velBruta.isFinite() && velBruta > 0.0) min(2.0, max(0.5, velBruta)) else 1.0
      val posAgora = posicaoDerivada(s, duracaoMs, tocando, vel) ?: continue

      val anterior = estadoBg[pacote]
      if (anterior != null && anterior.chave != chave) {
        fecharAnteriorBg(contexto, anterior, agoraMono)
      }
      val mesmo = if (anterior?.chave == chave) anterior else null
      var assistidoMs = mesmo?.assistidoMs ?: 0L
      if (mesmo != null && mesmo.tocando && agoraMono > mesmo.instanteMono) {
        val andouPos = max(0L, posAgora - mesmo.posicaoMs)
        val velTrecho = if (tocando) vel else mesmo.velocidade
        val maxRelogio = ((agoraMono - mesmo.instanteMono) * velTrecho).roundToLong()
        assistidoMs += min(maxRelogio, andouPos)
      }

      var contado = mesmo?.contado ?: false
      val limiteFracao = limiteFracaoDe(pacote, s, duracaoMs)
      val fracao = posAgora.toDouble() / duracaoMs.toDouble()
      if (!contado && fracao >= limiteFracao && assistidoMs >= (ASSISTIDO_MINIMO * duracaoMs).roundToLong()) {
        contado = true
        emitirVistoBg(contexto, s, assistidoMs)
      }

      val novo = AcompanhadoBg(
        chave = chave,
        posicaoMs = posAgora,
        instanteMono = agoraMono,
        tocando = tocando,
        velocidade = vel,
        assistidoMs = assistidoMs,
        contado = contado,
        duracaoMs = duracaoMs,
        snapshot = s,
      )
      estadoBg[pacote] = novo
      agendarChecagem(contexto, pacote, novo, limiteFracao)
    }

    // Fecha sessões que desapareceram (fechou o player no fim do episódio/filme).
    val removidos = estadoBg.keys.filter { it !in vistosAgora }
    for (pacote in removidos) {
      val anterior = estadoBg.remove(pacote) ?: continue
      agendados.remove(pacote)?.let { principal.removeCallbacks(it) }
      fecharAnteriorBg(contexto, anterior, agoraMono)
    }
  }

  private fun fecharAnteriorBg(contexto: Context, anterior: AcompanhadoBg, agoraMono: Long) {
    if (!anterior.tocando || anterior.contado || agoraMono <= anterior.instanteMono) return
    val delta = agoraMono - anterior.instanteMono
    val avancoProjetado = (delta * anterior.velocidade).roundToLong()
    val posProjetada = min(anterior.duracaoMs, anterior.posicaoMs + avancoProjetado)
    val assistidoFinal =
      anterior.assistidoMs + min(avancoProjetado, max(0L, posProjetada - anterior.posicaoMs))
    val pacote = anterior.snapshot["pacote"] as? String ?: return
    val limiteFracao = limiteFracaoDe(pacote, anterior.snapshot, anterior.duracaoMs)
    if (
      posProjetada.toDouble() / anterior.duracaoMs.toDouble() >= limiteFracao &&
      assistidoFinal >= (ASSISTIDO_MINIMO * anterior.duracaoMs).roundToLong()
    ) {
      emitirVistoBg(contexto, anterior.snapshot, assistidoFinal)
    }
  }

  private fun agendarChecagem(
    contexto: Context,
    pacote: String,
    atual: AcompanhadoBg,
    limiteFracao: Double,
  ) {
    agendados.remove(pacote)?.let { principal.removeCallbacks(it) }
    if (!atual.tocando || atual.contado) return
    val limiteMs = (limiteFracao * atual.duracaoMs).roundToLong()
    val necessarioMs = (ASSISTIDO_MINIMO * atual.duracaoMs).roundToLong()
    val faltaMidia = max(0L, max(limiteMs - atual.posicaoMs, necessarioMs - atual.assistidoMs))
    val restaMidia = max(0L, atual.duracaoMs - atual.posicaoMs)
    if (necessarioMs - atual.assistidoMs > restaMidia) return
    val esperaMs = max(1_000L, (faltaMidia / atual.velocidade).roundToLong() + 1_500L)
    val tarefa = Runnable {
      agendados.remove(pacote)
      if (ouvinteJs == null && segundoPlanoAtivo(contexto)) {
        processarSegundoPlano(contexto)
      }
    }
    agendados[pacote] = tarefa
    principal.postDelayed(tarefa, esperaMs)
  }

  private fun emitirVistoBg(contexto: Context, sessao: Map<String, Any?>, assistidoMs: Long) {
    val agoraReal = System.currentTimeMillis()
    val p = prefs(contexto)
    val arr = try {
      JSONArray(p.getString(CHAVE_FILA_VISTOS, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    val item = JSONObject().apply {
      put("sessao", sessaoParaJson(sessao))
      put("assistidoMs", assistidoMs)
      put("contadoEm", agoraReal)
    }
    arr.put(item)
    val aparado = JSONArray()
    val inicio = max(0, arr.length() - LIMITE_FILA)
    for (i in inicio until arr.length()) aparado.put(arr.get(i))
    p.edit().putString(CHAVE_FILA_VISTOS, aparado.toString()).apply()

    notificarConcluido(contexto, sessao)
  }

  private fun notificarConcluido(contexto: Context, sessao: Map<String, Any?>) {
    try {
      val nm = contexto.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val canal = NotificationChannel(
          CANAL_NOTIFICACAO,
          "Episódios e filmes assistidos",
          NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
          description = "Avisa quando um episódio ou filme terminou para marcar na estante."
        }
        nm.createNotificationChannel(canal)
      }

      @Suppress("UNCHECKED_CAST")
      val md = sessao["metadata"] as? Map<String, Any> ?: emptyMap()
      val titulo = (md[MediaMetadata.METADATA_KEY_TITLE] as? String)?.trim().orEmpty()
      val subtitulo = (md[MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE] as? String)?.trim().orEmpty()
      val resumo = listOf(titulo, subtitulo).filter { it.isNotEmpty() }.joinToString(" · ")
      val texto = if (resumo.isNotEmpty()) {
        "Terminou $resumo — Abra o Estanty para atualizar a estante"
      } else {
        "Você terminou de assistir — Abra o Estanty para atualizar a estante"
      }

      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("estanty://assistindo")).apply {
        setPackage(contexto.packageName)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      val pending = PendingIntent.getActivity(contexto, 7601, intent, flags)

      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(contexto, CANAL_NOTIFICACAO)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(contexto)
      }
      val icone = contexto.applicationInfo.icon
      val notificacao = builder
        .setSmallIcon(if (icone != 0) icone else android.R.drawable.ic_media_play)
        .setContentTitle("Estanty")
        .setContentText(texto)
        .setAutoCancel(true)
        .setContentIntent(pending)
        .build()

      nm.notify((resumo.hashCode() and 0x7fffffff), notificacao)
    } catch (_: SecurityException) {
      // Android 13+ sem POST_NOTIFICATIONS: a fila local continua intacta para o banner.
    } catch (_: Exception) {
      // Não derruba o serviço em segundo plano por falha de notificação.
    }
  }

  private fun controladores(contexto: Context, pacotes: Set<String>): List<MediaController> {
    if (pacotes.isEmpty() || !temAcesso(contexto)) return emptyList()
    return try {
      gerente(contexto).getActiveSessions(ouvinte(contexto)).filter { it.packageName in pacotes }
    } catch (_: SecurityException) {
      emptyList()
    }
  }

  private fun paraMapa(c: MediaController, agora: Long): Map<String, Any?> {
    val estado: PlaybackState? = c.playbackState
    return mapOf(
      "pacote" to c.packageName,
      "estado" to (estado?.state ?: PlaybackState.STATE_NONE),
      "posicaoMs" to (estado?.position ?: PlaybackState.PLAYBACK_POSITION_UNKNOWN),
      "atualizadoEm" to (estado?.lastPositionUpdateTime ?: 0L),
      "velocidade" to (estado?.playbackSpeed?.toDouble() ?: 0.0),
      "agora" to agora,
      "metadata" to metadata(c.metadata) + fontesExtras(c),
    )
  }

  private fun limpar(texto: CharSequence?): String? {
    val t = texto?.toString()?.replace(Regex("\\s+"), " ")?.trim().orEmpty()
    return if (t.isEmpty()) null else t.take(MAX_TEXTO)
  }

  // O que a sessão publica fora da MediaMetadata, e a notificação do player.
  // Cada fonte pode faltar (e costuma): quem decide o que vale é o núcleo.
  private fun fontesExtras(c: MediaController): Map<String, Any> {
    val saida = mutableMapOf<String, Any>()
    try {
      limpar(c.queueTitle)?.let { saida["${PREFIXO}FILA_TITULO"] = it }
      val ativo = c.playbackState?.activeQueueItemId
      if (ativo != null && ativo != MediaSession.QueueItem.UNKNOWN_ID.toLong()) {
        val item = c.queue?.firstOrNull { it.queueId == ativo }?.description
        limpar(item?.title)?.let { saida["${PREFIXO}FILA_ITEM_TITULO"] = it }
        limpar(item?.subtitle)?.let { saida["${PREFIXO}FILA_ITEM_SUBTITULO"] = it }
      }
    } catch (_: Exception) {
      // sessão destruída no meio da leitura
    }
    try {
      val extras = c.extras
      if (extras != null) {
        var n = 0
        for (chave in extras.keySet()) {
          if (n >= MAX_EXTRAS) break
          if (!EXTRA_DE_SERIE.containsMatchIn(chave)) continue
          @Suppress("DEPRECATION")
          val v = extras.get(chave) as? CharSequence ?: continue
          limpar(v)?.let {
            saida["${PREFIXO}EXTRA.$chave"] = it
            n += 1
          }
        }
      }
    } catch (_: Exception) {
      // Bundle com Parcelable de outra classe: não abre
    }
    notificacoesDeMidia[c.packageName]?.let { n ->
      n.titulo?.let { saida["${PREFIXO}NOTIFICACAO_TITULO"] = it }
      n.texto?.let { saida["${PREFIXO}NOTIFICACAO_TEXTO"] = it }
      n.subtexto?.let { saida["${PREFIXO}NOTIFICACAO_SUBTEXTO"] = it }
    }
    return saida
  }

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

  private fun duracaoDe(s: Map<String, Any?>): Long {
    @Suppress("UNCHECKED_CAST")
    val md = s["metadata"] as? Map<String, Any> ?: return 0L
    val d = (md[MediaMetadata.METADATA_KEY_DURATION] as? Number)?.toLong() ?: 0L
    return if (d > 0L) d else 0L
  }

  private fun chaveDe(pacote: String, s: Map<String, Any?>): String? {
    @Suppress("UNCHECKED_CAST")
    val md = s["metadata"] as? Map<String, Any> ?: return null
    val mediaId = (md[MediaMetadata.METADATA_KEY_MEDIA_ID] as? String)?.trim().orEmpty()
    if (mediaId.isNotEmpty()) return "$pacote#$mediaId"
    val titulo = (md[MediaMetadata.METADATA_KEY_TITLE] as? String)?.trim().orEmpty()
    val subtitulo = (md[MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE] as? String)?.trim().orEmpty()
    if (titulo.isEmpty() && subtitulo.isEmpty()) return null
    return "$pacote|$titulo|$subtitulo"
  }

  private fun limiteFracaoDe(pacote: String, s: Map<String, Any?>, duracaoMs: Long): Double {
    if (duracaoMs >= DURACAO_FILME_LONGO_MS) return FRACAO_FILME
    @Suppress("UNCHECKED_CAST")
    val md = s["metadata"] as? Map<String, Any> ?: emptyMap()
    val subtitulo = (md[MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE] as? String)?.trim().orEmpty()
    val ehCrunchy = pacote == "com.crunchyroll.crunchyroid"
    return if (!ehCrunchy && subtitulo.isEmpty()) FRACAO_FILME else FRACAO_EPISODIO
  }

  private fun posicaoDerivada(
    s: Map<String, Any?>,
    duracaoMs: Long,
    tocando: Boolean,
    vel: Double,
  ): Long? {
    val posBruta = (s["posicaoMs"] as? Number)?.toLong() ?: return null
    if (posBruta < 0L) return null
    var pos = posBruta
    val atualizadoEm = (s["atualizadoEm"] as? Number)?.toLong() ?: 0L
    val agora = (s["agora"] as? Number)?.toLong() ?: 0L
    if (tocando && atualizadoEm > 0L && agora >= atualizadoEm) {
      pos += ((agora - atualizadoEm) * vel).roundToLong()
    }
    return max(0L, min(duracaoMs, pos))
  }

  private fun sessaoParaJson(s: Map<String, Any?>): JSONObject {
    val obj = JSONObject()
    obj.put("pacote", s["pacote"] as? String ?: "")
    obj.put("estado", (s["estado"] as? Number)?.toInt() ?: 0)
    obj.put("posicaoMs", (s["posicaoMs"] as? Number)?.toLong() ?: -1L)
    obj.put("atualizadoEm", (s["atualizadoEm"] as? Number)?.toLong() ?: 0L)
    obj.put("velocidade", (s["velocidade"] as? Number)?.toDouble() ?: 1.0)
    obj.put("agora", (s["agora"] as? Number)?.toLong() ?: 0L)
    val mdObj = JSONObject()
    @Suppress("UNCHECKED_CAST")
    val md = s["metadata"] as? Map<String, Any> ?: emptyMap()
    for ((k, v) in md) mdObj.put(k, v)
    obj.put("metadata", mdObj)
    return obj
  }

  private fun jsonParaSessao(obj: JSONObject): Map<String, Any?> {
    val mdMap = mutableMapOf<String, Any>()
    val mdJson = obj.optJSONObject("metadata")
    if (mdJson != null) {
      val chaves = mdJson.keys()
      while (chaves.hasNext()) {
        val k = chaves.next()
        val v = mdJson.opt(k)
        if (v is Number) mdMap[k] = v.toDouble()
        else if (v is String) mdMap[k] = v
      }
    }
    return mapOf(
      "pacote" to obj.optString("pacote", ""),
      "estado" to obj.optInt("estado", 0),
      "posicaoMs" to obj.optLong("posicaoMs", -1L).toDouble(),
      "atualizadoEm" to obj.optLong("atualizadoEm", 0L).toDouble(),
      "velocidade" to obj.optDouble("velocidade", 1.0),
      "agora" to obj.optLong("agora", 0L).toDouble(),
      "metadata" to mdMap,
    )
  }

  private fun soltarControladores() {
    for ((c, cb) in acompanhados) {
      try {
        c.unregisterCallback(cb)
      } catch (_: Exception) {
        // controlador já destruído
      }
    }
    acompanhados.clear()
  }

  private fun soltarInscricao() {
    val app = contextoApp
    if (app != null) {
      aoTrocarSessoes?.let {
        try {
          gerente(app).removeOnActiveSessionsChangedListener(it)
        } catch (_: Exception) {
          // listener já removido
        }
      }
    }
    aoTrocarSessoes = null
    soltarControladores()
  }

  private fun cancelarAgendamentos() {
    for (r in agendados.values) principal.removeCallbacks(r)
    agendados.clear()
  }

  private fun soltarTudo() {
    notificacoesDeMidia.clear()
    soltarInscricao()
    cancelarAgendamentos()
    estadoBg.clear()
  }
}
