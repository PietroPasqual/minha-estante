import { useEffect, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import * as authService from "../../services/authService";
import * as backupService from "../../services/backupService";
import { limparNick, temaAtual, aplicarTema } from "../../lib/helpers";
import { IconOlho } from "../../components/Icons";

// ---------- Modal do Perfil ----------
// Nome, @nick, senha, tema, estante pública e backup.
export default function PerfilModal() {
  const { user, perfil, setPerfil, obras, setObras, fecharPerfil, mostrarToast } = useStore();
  const arquivoRef = useRef(null);

  const [nome, setNome] = useState(user?.user_metadata?.display_name || "");
  const [nick, setNick] = useState(perfil?.username || "");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [nova, setNova] = useState("");
  const [nova2, setNova2] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [tema, setTema] = useState(temaAtual());
  const [salvando, setSalvando] = useState(false);
  const [ocupadoShare, setOcupadoShare] = useState(false);

  // fecha com ESC, como no app atual
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && fecharPerfil();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fecharPerfil]);

  const linkPublico = perfil?.share_id
    ? `${location.origin}${location.pathname}?share=${perfil.share_id}`
    : "";

  const salvar = async () => {
    if (!nome.trim()) { mostrarToast("O nome de usuário não pode ficar vazio."); return; }

    // troca de senha: valida antes de mexer na conta
    if (nova || nova2) {
      if (nova.length < 6) { mostrarToast("A nova senha precisa ter ao menos 6 caracteres."); return; }
      if (nova !== nova2) { mostrarToast("As senhas não conferem."); return; }
      if (!senhaAtual) { mostrarToast("Digite a senha atual para confirmar a troca."); return; }
      const ok = await perfilService.conferirSenha(user.email, senhaAtual);
      if (!ok) { mostrarToast("Senha atual incorreta."); return; }
    }

    setSalvando(true);
    try {
      await perfilService.atualizarConta({ displayName: nome.trim(), novaSenha: nova || undefined });

      const campos = { display_name: nome.trim() };
      const limpo = limparNick(nick);
      if (limpo && limpo !== (perfil?.username || "")) {
        if (limpo.length < 3) { mostrarToast("O @nick precisa ter ao menos 3 caracteres."); setSalvando(false); return; }
        if (!(await perfilService.nickDisponivel(limpo))) {
          mostrarToast(`O @${limpo} já está em uso — escolha outro.`);
          setSalvando(false);
          return;
        }
        campos.username = limpo;
      }

      setPerfil(await perfilService.salvarPerfil(user.id, campos));
      mostrarToast(nova ? "Perfil e senha atualizados!" : "Perfil atualizado!");
      fecharPerfil();
    } catch (e) {
      mostrarToast(/same password|different from the old/i.test(e.message || "")
        ? "A nova senha precisa ser diferente da atual."
        : "Erro ao salvar: " + (e.message || e));
    } finally {
      setSalvando(false);
    }
  };

  const alternarShare = async () => {
    setOcupadoShare(true);
    try {
      const novo = await perfilService.alternarEstantePublica(user.id);
      setPerfil(novo);
      mostrarToast(novo.share_enabled ? "Estante pública ativada!" : "Estante pública desativada.");
    } catch (e) {
      mostrarToast("Erro ao alterar a estante pública.");
    } finally {
      setOcupadoShare(false);
    }
  };

  const exportar = () => {
    try {
      const n = backupService.exportarObras(obras);
      mostrarToast(`Exportadas ${n} obras.`);
    } catch (e) {
      mostrarToast(e.message);
    }
  };

  const importar = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const criadas = await backupService.importarObras(file, obras, user.id);
      if (!criadas.length) { mostrarToast("Todas as obras do arquivo já estão na estante."); return; }
      setObras([...criadas, ...obras]);
      mostrarToast(`Importadas ${criadas.length} obras novas.`);
    } catch (err) {
      mostrarToast("Arquivo inválido ou corrompido.");
    }
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && fecharPerfil()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Perfil">
        <h2 className="display">Perfil</h2>

        <div className="field">
          <label htmlFor="p-name">Nome de usuário</label>
          <input id="p-name" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={30} />
        </div>

        <div className="field">
          <label htmlFor="p-nick">Seu @nick <span className="label-hint">(único, para amigos te acharem)</span></label>
          <div className="name-row">
            <span className="nick-prefix">@</span>
            <input
              id="p-nick"
              value={nick}
              onChange={(e) => setNick(limparNick(e.target.value))}
              maxLength={20}
              autoCapitalize="none"
              placeholder="pietro_leitor"
            />
          </div>
        </div>

        <div className="field">
          <label>Email da conta</label>
          <input value={user?.email || ""} disabled />
        </div>

        <hr className="divider" />

        <div className="field">
          <label htmlFor="p-atual">Senha atual <span className="label-hint">(só para trocar a senha)</span></label>
          <input id="p-atual" type="password" autoComplete="current-password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="p-pass">Nova senha <span className="label-hint">(deixe em branco para não alterar)</span></label>
          <div className="pass-wrap">
            <input
              id="p-pass"
              type={verSenha ? "text" : "password"}
              autoComplete="new-password"
              minLength={6}
              value={nova}
              onChange={(e) => setNova(e.target.value)}
              placeholder="mínimo 6 caracteres"
            />
            <button type="button" className={`pass-eye ${verSenha ? "on" : ""}`} onClick={() => setVerSenha(!verSenha)} aria-label="Mostrar ou ocultar a senha">
              <IconOlho />
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="p-pass2">Confirmar nova senha</label>
          <input id="p-pass2" type="password" autoComplete="new-password" value={nova2} onChange={(e) => setNova2(e.target.value)} />
        </div>

        <hr className="divider" />

        <div className="field">
          <label>Aparência</label>
          <div className="chips">
            <button
              type="button"
              className="chip"
              onClick={() => { const t = tema === "dark" ? "light" : "dark"; aplicarTema(t); setTema(t); }}
            >
              {tema === "dark" ? "🌙 Tema escuro" : "☀️ Tema claro"}
            </button>
          </div>
        </div>

        <hr className="divider" />

        <div className="field">
          <label>Estante pública <span className="label-hint">(link só de leitura)</span></label>
          <div className="chips">
            <button
              type="button"
              className={`chip ${perfil?.share_enabled ? "on c-fav" : ""}`}
              onClick={alternarShare}
              disabled={ocupadoShare}
            >
              {perfil?.share_enabled ? "Ativada" : "Desativada"}
            </button>
          </div>
          {perfil?.share_enabled && linkPublico && (
            <div className="share-row">
              <input className="share-input mono" readOnly value={linkPublico} />
              <button
                type="button"
                className="btn-ghost"
                onClick={() => { navigator.clipboard?.writeText(linkPublico); mostrarToast("Link copiado!"); }}
              >
                Copiar
              </button>
            </div>
          )}
        </div>

        <hr className="divider" />

        <div className="field">
          <label>Backup <span className="label-hint">(salve ou restaure sua estante)</span></label>
          <div className="backup-row">
            <button type="button" className="btn-fetch" onClick={exportar}>⬇ Exportar dados</button>
            <button type="button" className="btn-fetch" onClick={() => arquivoRef.current?.click()}>⬆ Importar dados</button>
            <input ref={arquivoRef} type="file" accept="application/json" style={{ display: "none" }} onChange={importar} />
          </div>
          <div className="fetch-hint" style={{ marginTop: 6 }}>
            Exporta suas obras num arquivo. Guarde como segurança ou leve para outra conta.
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={fecharPerfil}>Cancelar</button>
          <button type="button" className="btn-primary" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </button>
        </div>

        <button type="button" className="btn-sair-perfil mobile-only" onClick={() => authService.logout()}>
          🚪 Sair da conta
        </button>
      </div>
    </div>
  );
}
