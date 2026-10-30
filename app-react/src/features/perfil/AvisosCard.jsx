import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import {
  pedirPermissao,
  permissaoAtual,
  suportaNotificacao,
  pushConfigurado,
  inscreverPush,
  avisosPausados,
  pausarAvisos,
  avisoDeTeste,
  endpointDestaInscricao,
} from "../../lib/notificacao";
import { soAtivas } from "../../lib/arquivo";
import { emConferida } from "../../lib/novidades";
import { IconSino } from "../../components/Icons";

// ---------- Avisos de capítulo novo ----------
// Saiu de dentro de Configurações porque não compartilha nada com o
// formulário da conta: tem o próprio estado (a permissão do navegador) e
// lê o que precisa direto da loja. Sem prop nenhuma.
//
// ---------- um interruptor de verdade ----------
// Depois de "Permitir", o botão travava em "Ativados" para sempre: o
// site não pode devolver a permissão, e desligar era só pelas
// configurações do navegador. Agora o mesmo botão pausa e retoma — a
// pausa é do app (ver `pausarAvisos`), e a permissão continua dada.
export default function AvisosCard() {
  const user = useStore((s) => s.user);
  const obras = useStore((s) => s.obras);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [permissao, setPermissao] = useState(permissaoAtual());
  const [pausados, setPausados] = useState(avisosPausados());
  const [ocupado, setOcupado] = useState(false);

  if (!suportaNotificacao()) return null;

  const ligados = permissao === "granted" && !pausados;
  // A mesma lista que a conferida vigia — se divergissem, o número aqui
  // prometeria avisos que nunca viriam.
  const vigiadas = soAtivas(obras).filter(emConferida).length;

  // A notificação local já funciona com a permissão; o push com o app
  // fechado depende da configuração do servidor.
  const inscrever = async () => {
    if (!pushConfigurado()) return;
    try {
      await perfilService.salvarInscricaoPush(user.id, await inscreverPush());
    } catch (e) {
      /* segue só com o aviso local */
    }
  };

  const ativar = async () => {
    const r = permissao === "granted" ? "granted" : await pedirPermissao();
    setPermissao(r);
    if (r !== "granted") {
      mostrarToast(
        r === "denied"
          ? "Avisos bloqueados. Libere nas configurações do navegador."
          : "Avisos não ativados."
      );
      return;
    }
    pausarAvisos(false);
    setPausados(false);
    mostrarToast("Avisos ativados! Você será avisado quando sair capítulo novo.");
    await inscrever();
  };

  const pausar = async () => {
    setOcupado(true);
    pausarAvisos(true);
    setPausados(true);
    try {
      const endpoint = await endpointDestaInscricao();
      if (endpoint) await perfilService.removerInscricaoPush(user.id, endpoint);
      mostrarToast("Avisos pausados neste aparelho.");
    } catch (e) {
      // A pausa local já vale: o app não mostra mais nada. O push do
      // servidor pode ainda chegar até a inscrição ser apagada.
      mostrarToast("Avisos pausados aqui, mas o servidor não confirmou. Tente de novo mais tarde.");
    } finally {
      setOcupado(false);
    }
  };

  const testar = async () => {
    if (!(await avisoDeTeste())) mostrarToast("Este aparelho não mostrou o aviso.");
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-avisos">
        Avisos de capítulo novo
      </span>
      <div className="chips" role="group" aria-labelledby="g-avisos">
        <button
          type="button"
          className={`chip ${ligados ? "on c-fav" : ""}`}
          aria-pressed={permissao === "denied" ? undefined : ligados}
          onClick={ligados ? pausar : ativar}
          disabled={permissao === "denied" || ocupado}
        >
          <IconSino />{" "}
          {ligados
            ? "Ativados"
            : permissao === "denied"
              ? "Bloqueados no navegador"
              : pausados && permissao === "granted"
                ? "Pausados — tocar para retomar"
                : "Ativar avisos"}
        </button>
        {ligados && (
          <button type="button" className="chip" onClick={testar}>
            Enviar aviso de teste
          </button>
        )}
      </div>
      <div className="fetch-hint" style={{ marginTop: 6 }}>
        {vigiadas === 0
          ? "Avisa quando sair capítulo novo dos mangás e animes que você está acompanhando — hoje não há nenhum."
          : `Vigiando ${vigiadas} ${
              vigiadas === 1 ? "obra" : "obras"
            } (mangás e animes em leitura ou ainda em lançamento).`}
        {ligados && " Toque em “Ativados” para pausar neste aparelho."}
      </div>
    </div>
  );
}
