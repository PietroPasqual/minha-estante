import { useEffect, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import * as authService from "../../services/authService";
import * as backupService from "../../services/backupService";
import { limparNick, temaAtual, aplicarTema } from "../../lib/helpers";
import { copiarTexto } from "../../lib/navegador";
import { pedirPermissao, permissaoAtual, suportaNotificacao, pushConfigurado, inscreverPush } from "../../lib/notificacao";
import { IconOlho, IconSino, IconSair, IconBaixar, IconEnviar } from "../../components/Icons";

// ---------- Aba Configurações: nome, @nick, e-mail, senha, tema, estante pública e backup ----------
export default function ConfiguracoesTab() {
  const { user, perfil, setPerfil, obras, setObras, mostrarToast, sairComSeguranca } = useStore();
  const arquivoRef = useRef(null);

  const [nome, setNome] = useState(user?.user_metadata?.display_name || "");
  const [nick, setNick] = useState(perfil?.username || "");
  const [bio, setBio] = useState(perfil?.bio || "");
  const [email, setEmail] = useState(user?.email || "");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [nova, setNova] = useState("");
  const [nova2, setNova2] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [tema, setTema] = useState(temaAtual());
  const [salvando, setSalvando] = useState(false);
  const [ocupadoShare, setOcupadoShare] = useState(false);
  const [permissao, setPermissao] = useState(permissaoAtual());

  // O perfil vem do banco DEPOIS que a tela monta. Como estes campos só
  // liam o valor inicial, abrir Configurações nesse intervalo mostrava
  // @nick e bio em branco — e "Salvar alterações" gravava o branco por
  // cima da bio que estava lá. Só preenche o que ainda está vazio, para
  // nunca atropelar o que a pessoa digitou.
  useEffect(() => {
    if (!perfil) return;
    setNick((v) => v || perfil.username || "");
    setBio((v) => v || perfil.bio || "");
    setNome((v) => v || perfil.display_name || "");
  }, [perfil]);

  // Liga os avisos de capítulo novo. A notificação local já funciona com a
  // permissão; o push com o app fechado depende da configuração do servidor.
  const ativarAvisos = async () => {
    const r = await pedirPermissao();
    setPermissao(r);
    if (r !== "granted") {
      mostrarToast(r === "denied"
        ? "Avisos bloqueados. Libere nas configurações do navegador."
        : "Avisos não ativados.");
      return;
    }
    mostrarToast("Avisos ativados! Você será avisado quando sair capítulo novo.");

    if (pushConfigurado()) {
      try {
        await perfilService.salvarInscricaoPush(user.id, await inscreverPush());
      } catch (e) { /* segue só com o aviso local */ }
    }
  };

  const linkPublico = perfil?.share_id
    ? `${location.origin}${location.pathname}?share=${perfil.share_id}`
    : "";

  const salvar = async () => {
    if (!nome.trim()) { mostrarToast("O nome de usuário não pode ficar vazio."); return; }

    const trocandoEmail = email.trim() && email.trim() !== user?.email;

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
      // O @nick é conferido ANTES de mexer na conta. Ao contrário, uma
      // troca de senha já tinha ido para o servidor quando o nick vinha
      // ocupado — a mensagem dizia só "@ já está em uso" e a pessoa saía
      // achando que nada havia mudado, mas a senha era outra.
      const campos = { display_name: nome.trim(), bio: bio.trim().slice(0, 300) };
      const limpo = limparNick(nick);
      if (limpo && limpo !== (perfil?.username || "")) {
        if (limpo.length < 3) { mostrarToast("O @nick precisa ter ao menos 3 caracteres."); return; }
        if (!(await perfilService.nickDisponivel(limpo))) {
          mostrarToast(`O @${limpo} já está em uso — escolha outro.`);
          return;
        }
        campos.username = limpo;
      }

      await perfilService.atualizarConta({
        displayName: nome.trim(),
        novoEmail: trocandoEmail ? email.trim() : undefined,
        novaSenha: nova || undefined,
      });

      setPerfil(await perfilService.salvarPerfil(user.id, campos));
      mostrarToast(trocandoEmail
        ? "Perfil atualizado! Confira seu e-mail antigo para confirmar a troca."
        : nova ? "Perfil e senha atualizados!" : "Perfil atualizado!");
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
    <div className="config-tab">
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
        <label htmlFor="p-bio">Bio <span className="label-hint">(aparece no seu perfil)</span></label>
        <textarea id="p-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} placeholder="Conte um pouco sobre você…" />
      </div>

      <div className="field">
        <label htmlFor="p-email">E-mail da conta</label>
        <input id="p-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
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

      {suportaNotificacao() && (
        <div className="field">
          <label>Avisos de capítulo novo</label>
          <div className="chips">
            <button
              type="button"
              className={`chip ${permissao === "granted" ? "on c-fav" : ""}`}
              onClick={ativarAvisos}
              disabled={permissao === "granted"}
            >
              <IconSino /> {permissao === "granted" ? "Ativados"
                : permissao === "denied" ? "Bloqueados no navegador"
                : "Ativar avisos"}
            </button>
          </div>
          <div className="fetch-hint" style={{ marginTop: 6 }}>
            Avisa quando sair capítulo novo dos mangás que você está lendo.
          </div>
        </div>
      )}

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
              onClick={async () => {
                const ok = await copiarTexto(linkPublico);
                mostrarToast(ok ? "Link copiado!" : "Não consegui copiar — selecione e copie o link acima.");
              }}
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
          <button type="button" className="btn-fetch" onClick={exportar}><IconBaixar /> Exportar dados</button>
          <button type="button" className="btn-fetch" onClick={() => arquivoRef.current?.click()}><IconEnviar /> Importar dados</button>
          <input ref={arquivoRef} type="file" accept="application/json" style={{ display: "none" }} onChange={importar} />
        </div>
        <div className="fetch-hint" style={{ marginTop: 6 }}>
          Exporta suas obras num arquivo. Guarde como segurança ou leve para outra conta.
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar alterações"}
        </button>
      </div>

      <button type="button" className="btn-sair-perfil" onClick={async () => { if (await sairComSeguranca()) authService.logout(); }}>
        <IconSair /> Sair da conta
      </button>
    </div>
  );
}
