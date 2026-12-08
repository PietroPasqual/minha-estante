package br.com.estanty.sessoesdemidia

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// ---------- as sessões de mídia dos streamings (ADR 0076) ----------
// O módulo só ENTREGA o que o sistema publica, em bruto: quem interpreta
// série, temporada e episódio é o núcleo em TypeScript, que tem teste.
//
// Privacidade: o sistema devolve as sessões de TODOS os apps de mídia
// (música, podcast, vídeo). O MonitorDeSessoes descarta, aqui no nativo, toda
// sessão cujo pacote não esteja na lista que o JS passa. O que não é de
// streaming nunca chega ao JavaScript.
class SessoesDeMidiaModule : Module() {
  private val contexto: Context
    get() = requireNotNull(appContext.reactContext) { "sem contexto do app" }

  override fun definition() = ModuleDefinition {
    Name("SessoesDeMidia")

    Events("aoMudar")

    // A pessoa concedeu o acesso em Ajustes? Sem ele, ler() devolve vazio.
    Function("temAcesso") {
      MonitorDeSessoes.temAcesso(contexto)
    }

    // Abre a tela do sistema onde se concede (ou tira) o acesso.
    Function("abrirAjustesDeAcesso") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      contexto.startActivity(intent)
    }

    // Uma leitura agora, só dos pacotes pedidos.
    Function("ler") { pacotes: List<String> ->
      MonitorDeSessoes.ler(contexto, pacotes.toSet())
    }

    // Avisa o JS ("aoMudar") quando uma sessão dos pacotes pedidos troca de
    // estado, de metadata ou aparece/some.
    Function("observar") { pacotes: List<String> ->
      MonitorDeSessoes.observarPeloJs(contexto, pacotes.toSet()) {
        sendEvent("aoMudar", emptyMap<String, Any>())
      }
    }

    Function("pararDeObservar") {
      MonitorDeSessoes.pararDeObservarPeloJs(contexto)
    }

    // Preferência opt-in de acompanhamento em segundo plano (desligada por padrão).
    Function("segundoPlanoAtivo") {
      MonitorDeSessoes.segundoPlanoAtivo(contexto)
    }

    Function("configurarSegundoPlano") { ativado: Boolean, pacotes: List<String> ->
      MonitorDeSessoes.configurarSegundoPlano(contexto, ativado, pacotes.toSet())
    }

    // Consome e limpa a fila de episódios/filmes detectados em segundo plano.
    Function("drenarVistosEmSegundoPlano") {
      MonitorDeSessoes.drenarVistosEmSegundoPlano(contexto)
    }

    OnDestroy {
      appContext.reactContext?.let { MonitorDeSessoes.pararDeObservarPeloJs(it) }
    }
  }
}
