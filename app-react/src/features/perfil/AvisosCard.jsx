import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import {
  pedirPermissao,
  permissaoAtual,
  suportaNotificacao,
  pushConfigurado,
  inscreverPush,
} from "../../lib/notificacao";
import { IconSino } from "../../components/Icons";

// ---------- Avisos de capítulo novo ----------
// Saiu de dentro de Configurações porque não compartilha nada com o
// formulário da conta: tem o próprio estado (a permissão do navegador) e
// lê o que precisa direto da loja. Sem prop nenhuma.
export default function AvisosCard() {
  const user = useStore((s) => s.user);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [permissao, setPermissao] = useState(permissaoAtual());

  if (!suportaNotificacao()) return null;

  // A notificação local já funciona com a permissão; o push com o app
  // fechado depende da configuração do servidor.
  const ativar = async () => {
    const r = await pedirPermissao();
    setPermissao(r);
    if (r !== "granted") {
      mostrarToast(
        r === "denied"
          ? "Avisos bloqueados. Libere nas configurações do navegador."
          : "Avisos não ativados."
      );
      return;
    }
    mostrarToast("Avisos ativados! Você será avisado quando sair capítulo novo.");

    if (pushConfigurado()) {
      try {
        await perfilService.salvarInscricaoPush(user.id, await inscreverPush());
      } catch (e) {
        /* segue só com o aviso local */
      }
    }
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-avisos">
        Avisos de capítulo novo
      </span>
      <div className="chips" role="group" aria-labelledby="g-avisos">
        <button
          type="button"
          className={`chip ${permissao === "granted" ? "on c-fav" : ""}`}
          onClick={ativar}
          disabled={permissao === "granted"}
        >
          <IconSino />{" "}
          {permissao === "granted"
            ? "Ativados"
            : permissao === "denied"
              ? "Bloqueados no navegador"
              : "Ativar avisos"}
        </button>
      </div>
      <div className="fetch-hint" style={{ marginTop: 6 }}>
        Avisa quando sair capítulo novo dos mangás que você está lendo.
      </div>
    </div>
  );
}
