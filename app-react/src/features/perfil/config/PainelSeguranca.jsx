import { useEffect, useState } from "react";
import { useStore } from "../../../store/useStore";
import * as perfilService from "../../../services/perfilService";
import { IconOlho, IconSair } from "../../../components/Icons";
import { DICA_SENHA, MINIMO_SENHA, problemaNaSenha } from "../../../lib/senha";
import { mensagemDeAuth } from "../../../lib/erroAuth";
import Modal from "../../../components/Modal";
import CabecalhoPainel from "./CabecalhoPainel";
import ConfirmarDescarte from "./ConfirmarDescarte";
import { useSalvarConta } from "./useSalvarConta";
import { marcarRascunho } from "./rascunho";

// ---------- Painel: Segurança ----------
// A troca de senha (senha atual, nova e a confirmação, com a dica e o
// olho de mostrar) e, embaixo, a saída dos outros aparelhos. As regras
// da senha (atual conferida antes, força por lib/senha.js, aviso de
// sucesso parcial) moram no `useSalvarConta`, dividido com Sua conta.
//
// Espelha o "Segurança e acesso à conta" do X só até onde o backend vai:
// não há lista de sessões nem de aparelhos — o Supabase não a entrega
// ao app —, então o que existe é o botão que derruba todas as outras de
// uma vez.
export default function PainelSeguranca() {
  const setPainelConfig = useStore((s) => s.setPainelConfig);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const conta = useSalvarConta();
  const { senhaAtual, nova, nova2 } = conta.campos;
  const [verSenha, setVerSenha] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [confirmandoAparelhos, setConfirmandoAparelhos] = useState(false);
  const [derrubando, setDerrubando] = useState(false);

  // Conferidas enquanto se digita, como no cadastro: antes a regra só
  // chegava num toast, depois do "Salvar". Quem julga é o
  // `problemaNaSenha`, e só ele — nada de medidor com opinião própria.
  const problemaDaNova = nova ? problemaNaSenha(nova) : null;
  const naoConferem = nova2 && nova !== nova2 ? "As senhas não conferem." : null;

  const voltar = () => (conta.sujo ? setConfirmandoSaida(true) : setPainelConfig(null));

  // O índice ao lado (no computador) precisa saber se há rascunho antes
  // de trocar o painel — ver `config/rascunho.js`. Zera ao desmontar:
  // painel fechado não tem rascunho.
  useEffect(() => {
    marcarRascunho(conta.sujo);
    return () => marcarRascunho(false);
  }, [conta.sujo]);

  // ---------- sair dos outros aparelhos ----------
  // Confirmação antes, e com o custo escrito nela: os outros aparelhos
  // não recebem aviso nenhum, e o que estava enfileirado sem rede neles
  // (lib/fila.js) só entra depois que a pessoa entrar de novo lá — a
  // fila é da conta e continua guardada, mas fica esperando um login que
  // ela não sabe que precisa fazer. É a decisão do item 22 do
  // PENDENTE.md, e dizer isso é parte de tomá-la.
  //
  // O toast diz "em até uma hora", e não "agora": o servidor revoga a
  // renovação, e cada aparelho cai quando o token dele vencer.
  const derrubarOutros = async () => {
    setDerrubando(true);
    try {
      await perfilService.sairDosOutrosAparelhos();
      setConfirmandoAparelhos(false);
      mostrarToast("Feito. Os outros aparelhos saem da conta em até uma hora.");
    } catch (e) {
      mostrarToast(mensagemDeAuth(e, "Não foi possível sair dos outros aparelhos."));
    } finally {
      setDerrubando(false);
    }
  };

  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Segurança" onVoltar={voltar} />

      <div className="field">
        <label htmlFor="p-atual">
          Senha atual <span className="label-hint">(para trocar a senha ou o e-mail)</span>
        </label>
        <input
          id="p-atual"
          type="password"
          autoComplete="current-password"
          value={senhaAtual}
          onChange={(e) => conta.setSenhaAtual(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="p-pass">
          Nova senha <span className="label-hint">(deixe em branco para não alterar)</span>
        </label>
        <div className="pass-wrap">
          <input
            id="p-pass"
            type={verSenha ? "text" : "password"}
            autoComplete="new-password"
            minLength={MINIMO_SENHA}
            value={nova}
            onChange={(e) => conta.setNova(e.target.value)}
            placeholder={DICA_SENHA}
            aria-invalid={!!problemaDaNova}
            aria-describedby="p-pass-aviso"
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
        <p
          className={`auth-aviso ${problemaDaNova ? "err" : ""}`}
          id="p-pass-aviso"
          aria-live="polite"
        >
          {problemaDaNova}
        </p>
      </div>
      <div className="field">
        <label htmlFor="p-pass2">Confirmar nova senha</label>
        <input
          id="p-pass2"
          type="password"
          autoComplete="new-password"
          value={nova2}
          onChange={(e) => conta.setNova2(e.target.value)}
          aria-invalid={!!naoConferem}
          aria-describedby="p-pass2-aviso"
        />
        <p
          className={`auth-aviso ${naoConferem ? "err" : ""}`}
          id="p-pass2-aviso"
          aria-live="polite"
        >
          {naoConferem}
        </p>
      </div>

      <div className="modal-actions">
        {/* Aceso quando há senha digitada — e também depois de um
            sucesso parcial, com os campos já vazios de propósito: a
            segunda tentativa, que salva só o perfil, precisa deste
            botão. Ver `falhaParcial` no `useSalvarConta`. */}
        <button
          type="button"
          className="btn-primary"
          onClick={conta.salvar}
          disabled={conta.salvando || (!conta.sujo && !conta.falhaParcial)}
        >
          {conta.salvando ? "Salvando…" : "Salvar alterações"}
        </button>
      </div>

      <hr className="divider" />

      {/* Depois da senha, e separado por uma linha: trocar a senha é o
          gesto de todo dia; derrubar os outros aparelhos é o de quem
          esqueceu a conta aberta num computador emprestado. O `id` é o
          destino da busca ("aparelhos", "sessões"). */}
      <div className="field" id="g-aparelhos">
        <span className="rotulo-grupo" id="g-aparelhos-rotulo">
          Outros aparelhos <span className="label-hint">(este continua conectado)</span>
        </span>
        <div className="backup-row" role="group" aria-labelledby="g-aparelhos-rotulo">
          <button type="button" className="btn-fetch" onClick={() => setConfirmandoAparelhos(true)}>
            <IconSair /> Sair de todos os outros aparelhos
          </button>
        </div>
        <div className="fetch-hint" style={{ marginTop: 6 }}>
          Para quando você deixou a conta aberta num celular ou computador que não é seu.
        </div>
      </div>

      {confirmandoSaida && (
        <ConfirmarDescarte
          aoFicar={() => setConfirmandoSaida(false)}
          aoDescartar={() => setPainelConfig(null)}
        />
      )}

      {confirmandoAparelhos && (
        <Modal
          onClose={() => !derrubando && setConfirmandoAparelhos(false)}
          className="pequeno"
          rotulo="Sair de todos os outros aparelhos"
        >
          <h2>Sair dos outros aparelhos?</h2>
          <p>
            Todo celular e computador em que esta conta está aberta vai sair dela em até uma hora.
            Este aparelho continua conectado.
          </p>
          <p>
            Atenção: o que foi marcado sem internet num desses aparelhos só entra na estante depois
            que você entrar de novo nele.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setConfirmandoAparelhos(false)}
              disabled={derrubando}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary danger"
              onClick={derrubarOutros}
              disabled={derrubando}
            >
              {derrubando ? "Saindo…" : "Sair dos outros"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
