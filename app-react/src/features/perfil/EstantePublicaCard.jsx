import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import { compartilhar } from "../../lib/navegador";

// ---------- Estante pública (link só de leitura) ----------
// Ilha independente dentro de Configurações: mexe só no perfil e tem o
// próprio estado de "ocupado". Não recebe prop nenhuma.
export default function EstantePublicaCard() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [ocupado, setOcupado] = useState(false);
  // Duas etapas para girar o link, e não um `confirm()` do navegador: a
  // ação é irreversível (o endereço antigo morre na hora) e em alguns
  // navegadores dentro de apps o `confirm` é bloqueado — o mesmo motivo
  // que tirou o `prompt()` da meta semanal.
  const [confirmandoGiro, setConfirmandoGiro] = useState(false);

  const link = perfil?.share_id
    ? `${location.origin}${location.pathname}?share=${perfil.share_id}`
    : "";

  const girar = async () => {
    if (!confirmandoGiro) {
      setConfirmandoGiro(true);
      return;
    }
    setConfirmandoGiro(false);
    setOcupado(true);
    try {
      const novo = await perfilService.girarLinkPublico(user.id);
      setPerfil(novo);
      mostrarToast("Link novo gerado. O anterior parou de funcionar.");
    } catch (e) {
      mostrarToast("Não consegui gerar um link novo.");
    } finally {
      setOcupado(false);
    }
  };

  const alternar = async () => {
    setOcupado(true);
    try {
      const novo = await perfilService.alternarEstantePublica(user.id);
      setPerfil(novo);
      mostrarToast(novo.share_enabled ? "Estante pública ativada!" : "Estante pública desativada.");
    } catch (e) {
      mostrarToast("Erro ao alterar a estante pública.");
    } finally {
      setOcupado(false);
    }
  };

  // ---------- a folha do sistema, quando existir ----------
  // No celular, copiar é o primeiro de quatro passos ("abra o app, cole,
  // envie"). A folha do sistema faz em um. No PC, e onde a API não
  // existe, o `compartilhar` cai sozinho no copiar de sempre.
  //
  // Os quatro retornos viram três respostas na tela: quem compartilhou
  // já viu o app de destino abrir e não precisa de aviso; quem cancelou
  // desistiu de propósito, e um toast ali seria discordar dela.
  const copiar = async () => {
    const r = await compartilhar({
      titulo: "Estanty",
      texto: "Minha estante no Estanty",
      url: link,
    });
    if (r === "compartilhado" || r === "cancelado") return;
    mostrarToast(
      r === "copiado" ? "Link copiado!" : "Não consegui copiar — selecione e copie o link acima."
    );
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-publica">
        Estante pública <span className="label-hint">(link só de leitura)</span>
      </span>
      <div className="chips" role="group" aria-labelledby="g-publica">
        <button
          type="button"
          className={`chip ${perfil?.share_enabled ? "on c-fav" : ""}`}
          onClick={alternar}
          disabled={ocupado}
        >
          {perfil?.share_enabled ? "Ativada" : "Desativada"}
        </button>
      </div>
      {perfil?.share_enabled && link && (
        <div className="share-row">
          <input className="share-input mono" readOnly value={link} />
          <button type="button" className="btn-ghost" onClick={copiar}>
            Copiar
          </button>
        </div>
      )}
      {perfil?.share_enabled && link && (
        <>
          <button
            type="button"
            className={`link-btn apoio-girar ${confirmandoGiro ? "confirmando" : ""}`}
            onClick={girar}
            disabled={ocupado}
          >
            {confirmandoGiro ? "Confirmar? O link atual para de funcionar" : "Gerar novo link"}
          </button>
          {confirmandoGiro && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setConfirmandoGiro(false)}
              disabled={ocupado}
            >
              Cancelar
            </button>
          )}
        </>
      )}
    </div>
  );
}
