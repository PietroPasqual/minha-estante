import { useState } from "react";
import * as authService from "../../services/authService";
import { mensagemDeAuth } from "../../lib/erroAuth";
import { problemaNaSenha, DICA_SENHA, MINIMO_SENHA } from "../../lib/senha";
import { IconOlho } from "../../components/Icons";
import VitrineEntrada from "./VitrineEntrada";
import { useTelaLarga } from "../../hooks/useTelaLarga";

// ---------- Tela de entrada (login / criar conta / recuperar) ----------
// `modoInicial` chega da PortaDeEntrada: quem clicou em "Criar conta" na
// apresentação já cai no formulário de cadastro. O padrão continua sendo
// "login", que é o caso de quem abre o app direto.
export default function AuthScreen({ modoInicial = "login" }) {
  // A vitrine do lado direito só existe acima deste piso — ver o
  // comentário junto do JSX, lá embaixo.
  const largo = useTelaLarga(1000);
  const [modo, setModo] = useState(modoInicial); // login | cadastro
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();

    // A conferida acontece ANTES da rede, e só no cadastro: no login a
    // senha já existe, e recusar aqui trancaria quem criou a conta
    // quando a regra do servidor era outra.
    if (modo === "cadastro") {
      const problema = problemaNaSenha(senha);
      if (problema) {
        setMsg(problema);
        return;
      }
    }

    setOcupado(true);
    setMsg(modo === "login" ? "Entrando…" : "Criando sua conta…");
    try {
      if (modo === "login") {
        await authService.login(email, senha);
      } else {
        await authService.cadastrar(email, senha, nome.trim() || "Leitor");
        setMsg("Conta criada! Confira seu email se for pedido.");
      }
    } catch (err) {
      setMsg(mensagemDeAuth(err));
    } finally {
      setOcupado(false);
    }
  };

  const esqueci = async () => {
    if (!email.trim()) {
      setMsg("Digite seu email primeiro.");
      return;
    }
    try {
      await authService.recuperarSenha(email);
      setMsg("Enviamos um link de recuperação para seu email.");
    } catch (err) {
      setMsg(mensagemDeAuth(err, "Não foi possível enviar o link."));
    }
  };

  return (
    <div id="auth-view">
      <header className="masthead">
        <div className="masthead-inner">
          <h1 className="display">
            Estanty
            <span className="bar" />
          </h1>
        </div>
      </header>

      {/* ---------- a segunda região, só no PC ----------
          Renderizada por condição e não escondida por CSS: a vitrine
          monta um `Card` de verdade, que assina uma dúzia de campos da
          loja. Com `display: none` ele continuaria montado no celular,
          assinando e redesenhando, para nunca aparecer. Ver
          hooks/useTelaLarga.js. */}
      <div className={`auth-wrap ${largo ? "com-vitrine" : ""}`}>
        <div className="auth-card">
          <h2 className="display">{modo === "login" ? "Entrar" : "Criar conta"}</h2>
          <p className="sub">Sua estante te acompanha em qualquer dispositivo.</p>

          <form onSubmit={enviar}>
            {modo === "cadastro" && (
              <div className="field">
                <label htmlFor="auth-name">Nome de usuário</label>
                <input
                  id="auth-name"
                  autoComplete="nickname"
                  maxLength={30}
                  placeholder="Como quer ser chamado?"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                placeholder="voce@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="auth-pass">Senha</label>
              <div className="pass-wrap">
                <input
                  id="auth-pass"
                  type={verSenha ? "text" : "password"}
                  autoComplete={modo === "login" ? "current-password" : "new-password"}
                  required
                  minLength={MINIMO_SENHA}
                  placeholder={DICA_SENHA}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <button
                  type="button"
                  className={`pass-eye ${verSenha ? "on" : ""}`}
                  onClick={() => setVerSenha(!verSenha)}
                  aria-label="Mostrar ou ocultar a senha"
                >
                  <IconOlho />
                </button>
              </div>
            </div>

            <div className="auth-msg">{msg}</div>

            <div className="auth-actions">
              <button type="submit" className="btn-primary" disabled={ocupado}>
                {modo === "login" ? "Entrar" : "Criar conta"}
              </button>
            </div>
          </form>

          <p className="auth-switch">
            <span>{modo === "login" ? "Não tem conta?" : "Já tem conta?"}</span>{" "}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setModo(modo === "login" ? "cadastro" : "login");
                setMsg("");
              }}
            >
              {modo === "login" ? "Criar conta" : "Entrar"}
            </button>
          </p>

          {modo === "login" && (
            <p className="auth-switch">
              <button
                type="button"
                className="link-btn"
                style={{ color: "var(--muted)" }}
                onClick={esqueci}
              >
                Esqueci minha senha
              </button>
            </p>
          )}
        </div>
        {largo && <VitrineEntrada />}
      </div>
    </div>
  );
}
