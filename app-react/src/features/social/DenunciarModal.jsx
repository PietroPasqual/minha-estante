import { useState } from "react";
import Modal from "../../components/Modal";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import { LIMITE_DETALHES, MOTIVOS, NOME_DO_TIPO } from "../../lib/denuncias";
import { denunciar } from "../../services/denunciaService";
import "./social.css";

// ---------- Denunciar conteúdo ----------
// Abre pelo "⋯" das três telas que mostram conteúdo de outra pessoa:
// perfil do amigo, estante do amigo e conversa. O alvo chega pronto na
// loja (`denunciaAberta`), fotografado no instante do toque.
//
// ---------- o que esta tela NÃO faz ----------
// Não decide nada. Não sabe se o alvo existe, se a pessoa pode vê-lo, se
// já denunciou antes ou se passou do limite da hora — tudo isso é a
// função `denunciar` do banco, e é lá que precisa ser, porque a chamada
// se monta à mão com a chave `anon`, que é pública. O que chega de volta
// são frases prontas (lib/denuncias.js), e cada motivo de recusa tem a
// sua: "já denunciou" é aviso, não falha.
//
// ---------- e por que a confirmação não conta nada ----------
// O aviso de sucesso diz que foi recebida e para. Não devolve o id, nem
// diz quantas denúncias aquele alvo tem, nem o que vai acontecer — isso
// é informação interna da moderação, e mostrá-la faria da tela um jeito
// de descobrir o estado da fila.

export default function DenunciarModal() {
  const alvo = useStore((s) => s.denunciaAberta);
  const fecharDenuncia = useStore((s) => s.fecharDenuncia);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [motivo, setMotivo] = useState("");
  const [detalhes, setDetalhes] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  if (!alvo) return null;
  const oQue = NOME_DO_TIPO[alvo.tipo] || "conteúdo";

  const fechar = () => {
    if (enviando) return;
    fecharDenuncia();
  };

  const enviar = async () => {
    const minha = guardaDeConta(useStore.getState);
    setErro("");
    setEnviando(true);
    try {
      await denunciar({ tipo: alvo.tipo, alvoId: alvo.alvoId, motivo, detalhes });
      if (!minha()) return;
      mostrarToast("Denúncia enviada. Obrigado por avisar.");
      fecharDenuncia();
    } catch (e) {
      if (!minha()) return;
      // O erro fica NO MODAL, e não num toast que some: metade deles
      // ("escolha um motivo", "os detalhes ficaram longos") é coisa que
      // a pessoa corrige ali mesmo, e o modal não fecha por isso.
      setErro(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal onClose={fechar} className="pequeno" rotulo="Denunciar conteúdo">
      <h2 className="display">Denunciar {oQue}</h2>
      {alvo.titulo && <p className="denuncia-alvo">{alvo.titulo}</p>}

      <fieldset className="denuncia-motivos">
        <legend>Qual é o motivo?</legend>
        {MOTIVOS.map((m) => (
          <label key={m.valor} className="denuncia-motivo">
            <input
              type="radio"
              name="denuncia-motivo"
              value={m.valor}
              checked={motivo === m.valor}
              onChange={() => setMotivo(m.valor)}
            />
            <span>{m.rotulo}</span>
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="denuncia-detalhes">Detalhes (opcional)</label>
        <textarea
          id="denuncia-detalhes"
          value={detalhes}
          onChange={(e) => setDetalhes(e.target.value)}
          placeholder="O que aconteceu?"
          maxLength={LIMITE_DETALHES}
          rows={3}
        />
      </div>

      {erro && (
        <p className="denuncia-erro" role="alert">
          {erro}
        </p>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar} disabled={enviando}>
          Cancelar
        </button>
        {/* Desabilitado sem motivo escolhido: o banco recusaria de
            qualquer jeito, e deixar clicável só troca um controle
            desligado por uma viagem perdida e uma frase de erro. */}
        <button
          type="button"
          className="btn-primary danger"
          onClick={enviar}
          disabled={enviando || !motivo}
        >
          {enviando ? "Enviando…" : "Denunciar"}
        </button>
      </div>
    </Modal>
  );
}
