import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as backupService from "../../services/backupService";
import * as perfilService from "../../services/perfilService";
import * as contaService from "../../services/contaService";
import { filaLimpar } from "../../lib/fila";
import { contarParaApagar, nickConfere } from "../../lib/exclusao";
import { logout } from "../../services/authService";

// ---------- Apagar a conta ----------
// O fluxo dos passos 1 a 6 do `supabase/EXCLUSAO-DE-CONTA.md`. Os passos
// 7 a 9 são da Edge Function; o 10 é o `logout` no fim daqui.
//
// Fica no fim de Configurações, separado por uma linha, porque nada mais
// nesta tela é irreversível — e porque quem procura isto sabe o que
// procura, enquanto quem não procura não deve tropeçar.
export default function ApagarContaCard() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const mostrarToast = useStore((s) => s.mostrarToast);

  const [passo, setPasso] = useState(null); // null = fechado
  const [contagem, setContagem] = useState(null);
  const [senha, setSenha] = useState("");
  const [nick, setNick] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [faltou, setFaltou] = useState(null);

  const meuNick = perfil?.username || "";

  const fechar = () => {
    setPasso(null);
    setSenha("");
    setNick("");
    setErro("");
    setFaltou(null);
  };

  // ---------- passo 1 e 2: pedir, e mostrar o que some ----------
  // As contagens saem da MESMA consulta da exportação completa. Não é
  // economia de código: é a garantia de que o relatório não promete
  // apagar uma coisa e a exportação leva outra.
  const abrir = async () => {
    setPasso("relatorio");
    setOcupado(true);
    setErro("");
    try {
      const dados = await backupService.reunirTodosOsDados(user.id);
      setContagem(contarParaApagar(dados));
    } catch {
      // Sem o relatório a pessoa decidiria às cegas. Melhor dizer que
      // não deu do que mostrar uma lista incompleta como se fosse tudo.
      setErro("Não foi possível contar o que será apagado. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  // ---------- passo 4: reautenticação ----------
  // Mesma porta da troca de senha. Uma sessão esquecida aberta num
  // computador emprestado não pode apagar uma conta.
  const conferirASenha = async () => {
    setOcupado(true);
    setErro("");
    try {
      if (await perfilService.conferirSenha(user.email, senha)) setPasso("nick");
      else setErro("Senha incorreta.");
    } catch {
      setErro("Não foi possível conferir a senha agora.");
    } finally {
      setOcupado(false);
    }
  };

  // ---------- passos 6 a 10 ----------
  const apagar = async () => {
    setOcupado(true);
    setErro("");
    try {
      // Passo 6, e ANTES da chamada: se a fila esvaziar depois, ela
      // tenta gravar em nome de um usuário que já não existe. A conta
      // vai nomeada de propósito — ver o comentário do `filaLimpar`.
      filaLimpar(user.id);

      const { faltou: naoDeu } = await contaService.apagarConta();
      if (naoDeu.length) {
        // Seção 5: mostrar o que faltou em vez de dizer "conta apagada".
        setFaltou(naoDeu);
        return;
      }
      await logout();
    } catch (e) {
      setErro(e.message || "Não foi possível apagar a conta.");
    } finally {
      setOcupado(false);
    }
  };

  if (!user) return null;

  return (
    <section className="card apagar-conta">
      <h3 className="card-title display">Apagar minha conta</h3>

      {passo === null && (
        <>
          <p className="apagar-conta-aviso">
            Some tudo: estante, anotações, histórico, listas e conversas. Não dá para desfazer.
          </p>
          <button className="con-btn perigo" onClick={abrir}>
            Quero apagar minha conta
          </button>
        </>
      )}

      {passo !== null && (
        <div className="apagar-conta-fluxo">
          {erro && <p className="apagar-conta-erro">{erro}</p>}

          {passo === "relatorio" && (
            <>
              <p>Isto será apagado:</p>
              {ocupado && <p className="loading mono">contando…</p>}
              {contagem && (
                <ul className="apagar-conta-lista">
                  {contagem.map((l) => (
                    <li key={l.rotulo}>
                      <strong>{l.n}</strong> {l.rotulo}
                    </li>
                  ))}
                </ul>
              )}
              {contagem && !contagem.length && <p>Não há nada guardado nesta conta.</p>}
              <p className="apagar-conta-aviso">
                As mensagens somem também para quem conversou com você.
              </p>
              <div className="apagar-conta-botoes">
                <button className="con-btn" onClick={fechar}>
                  Cancelar
                </button>
                <button
                  className="con-btn perigo"
                  disabled={ocupado}
                  onClick={() => setPasso("backup")}
                >
                  Continuar
                </button>
              </div>
            </>
          )}

          {passo === "backup" && (
            <>
              {/* Passo 3. Apagar sem oferecer a cópia antes seria pedir
                  uma decisão irreversível sem dar o que ela custa. */}
              <p>Antes de apagar, baixe uma cópia de tudo. Depois não há de onde recuperar.</p>
              <div className="apagar-conta-botoes">
                <button className="con-btn" onClick={fechar}>
                  Cancelar
                </button>
                <button
                  className="con-btn"
                  disabled={ocupado}
                  onClick={async () => {
                    setOcupado(true);
                    try {
                      await backupService.exportarTodosOsDados(user.id);
                      mostrarToast("Cópia baixada.");
                    } catch (e) {
                      setErro(e.message);
                    } finally {
                      setOcupado(false);
                    }
                  }}
                >
                  Baixar meus dados
                </button>
                <button className="con-btn perigo" onClick={() => setPasso("senha")}>
                  Já baixei, continuar
                </button>
              </div>
            </>
          )}

          {passo === "senha" && (
            <>
              <label htmlFor="apagar-senha">Digite sua senha para continuar</label>
              <input
                id="apagar-senha"
                type="password"
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
              <div className="apagar-conta-botoes">
                <button className="con-btn" onClick={fechar}>
                  Cancelar
                </button>
                <button
                  className="con-btn perigo"
                  disabled={ocupado || !senha}
                  onClick={conferirASenha}
                >
                  Continuar
                </button>
              </div>
            </>
          )}

          {passo === "nick" && (
            <>
              {/* Passo 5: um segundo clique é reflexo; escrever o próprio
                  nome é uma frase que a pessoa lê. */}
              <label htmlFor="apagar-nick">
                Para confirmar, digite <strong>@{meuNick}</strong>
              </label>
              <input
                id="apagar-nick"
                type="text"
                autoComplete="off"
                value={nick}
                onChange={(e) => setNick(e.target.value)}
              />
              <div className="apagar-conta-botoes">
                <button className="con-btn" onClick={fechar}>
                  Cancelar
                </button>
                <button
                  className="con-btn perigo"
                  disabled={ocupado || !nickConfere(nick, meuNick)}
                  onClick={apagar}
                >
                  Apagar para sempre
                </button>
              </div>
            </>
          )}

          {faltou && (
            <>
              {/* Nem tudo saiu. Dizer "conta apagada" aqui seria a mentira
                  mais cara que esta tela pode contar. */}
              <p className="apagar-conta-erro">
                A conta NÃO foi apagada por inteiro. Ficou pendente: {faltou.join(", ")}. Entre de
                novo e repita — cada tentativa encontra menos coisa.
              </p>
              <button className="con-btn" onClick={fechar}>
                Fechar
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
