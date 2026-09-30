import { useState } from "react";
import { useCampos } from "../../store/useCampos";
import { atualizarConta } from "../../services/perfilService";
import { IconOlho } from "../../components/Icons";
import Modal from "../../components/Modal";
import { problemaNaSenha, DICA_SENHA, MINIMO_SENHA } from "../../lib/senha";
import { mensagemDeAuth } from "../../lib/erroAuth";
import MensagemDaEntrada from "./MensagemDaEntrada.jsx";
import { erroDeEntrada } from "./mensagemDaEntrada";

// ---------- Definir nova senha ----------
// Aparece quando o usuário chega pelo link de recuperação do email.
export default function RecoveryModal() {
  const { fecharRecovery, mostrarToast } = useCampos("fecharRecovery", "mostrarToast");
  const [nova, setNova] = useState("");
  const [nova2, setNova2] = useState("");
  const [ver, setVer] = useState(false);
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    // ---------- a TERCEIRA tela que pede senha ----------
    // As outras duas (entrada e Configurações) já passavam por
    // lib/senha.js; esta ficou para trás e conferia só o tamanho. Com
    // "Letters and digits" ligado no painel do Supabase, uma senha só de
    // letras passava daqui e era recusada pelo servidor — e justamente
    // quem chega aqui não tem alternativa: veio pelo link de
    // recuperação, está trancado para fora da conta.
    const problema = problemaNaSenha(nova);
    if (problema) {
      setMsg(erroDeEntrada(problema));
      return;
    }
    if (nova !== nova2) {
      setMsg(erroDeEntrada("As senhas não conferem."));
      return;
    }
    setSalvando(true);
    try {
      await atualizarConta({ novaSenha: nova });
      mostrarToast("Senha alterada! Você já está conectado.");
      fecharRecovery();
    } catch (e) {
      // A tradução do "same password" estava escrita à mão aqui também,
      // e era a terceira cópia da mesma coisa. Agora é a porta única.
      setMsg(erroDeEntrada(mensagemDeAuth(e, "Não foi possível alterar a senha.")));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal onClose={fecharRecovery} rotulo="Definir nova senha">
      <h2 className="display">Nova senha</h2>
      <p className="sub">Você chegou pelo link de recuperação. Escolha uma senha nova.</p>

      <div className="field">
        <label htmlFor="rec-pass">Nova senha</label>
        <div className="pass-wrap">
          <input
            id="rec-pass"
            type={ver ? "text" : "password"}
            autoComplete="new-password"
            minLength={MINIMO_SENHA}
            value={nova}
            onChange={(e) => {
              setNova(e.target.value);
              setMsg(null);
            }}
            placeholder={DICA_SENHA}
            autoFocus
          />
          <button
            type="button"
            className={`pass-eye ${ver ? "on" : ""}`}
            onClick={() => setVer(!ver)}
            aria-label="Mostrar ou ocultar a senha"
          >
            <IconOlho />
          </button>
        </div>
      </div>

      <div className="field">
        <label htmlFor="rec-pass2">Confirmar nova senha</label>
        <input
          id="rec-pass2"
          type="password"
          autoComplete="new-password"
          value={nova2}
          onChange={(e) => {
            setNova2(e.target.value);
            setMsg(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && salvar()}
        />
      </div>

      <MensagemDaEntrada mensagem={msg} />

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fecharRecovery}>
          Agora não
        </button>
        <button type="button" className="btn-primary" onClick={salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar nova senha"}
        </button>
      </div>
    </Modal>
  );
}
