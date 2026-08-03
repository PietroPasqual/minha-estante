import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import { copiarTexto, compartilhar } from "../../lib/navegador";

// ---------- Estante pública (link só de leitura) ----------
// Ilha independente dentro de Configurações: mexe só no perfil e tem o
// próprio estado de "ocupado". Não recebe prop nenhuma.
export default function EstantePublicaCard() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [ocupado, setOcupado] = useState(false);

  const link = perfil?.share_id
    ? `${location.origin}${location.pathname}?share=${perfil.share_id}`
    : "";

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

  const copiar = async () => {
    const ok = await copiarTexto(link);
    mostrarToast(ok ? "Link copiado!" : "Não consegui copiar — selecione e copie o link acima.");
  };

  // No celular abre a folha do sistema (WhatsApp, Discord…); no desktop,
  // onde a Web Share API não existe, cai para copiar — que é o que a
  // pessoa faria de qualquer jeito.
  const enviar = async () => {
    const r = await compartilhar({
      titulo: "Minha estante",
      texto: "Dá uma olhada no que ando lendo 📚",
      url: link,
    });
    if (r === "reserva") copiar();
  };

  return (
    <div className="field">
      <label>Estante pública <span className="label-hint">(link só de leitura)</span></label>
      <div className="chips">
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
          <button type="button" className="btn-ghost" onClick={enviar}>Enviar</button>
          <button type="button" className="btn-ghost" onClick={copiar}>Copiar</button>
        </div>
      )}
    </div>
  );
}
