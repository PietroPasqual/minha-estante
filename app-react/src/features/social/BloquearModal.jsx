import { useState } from "react";
import Modal from "../../components/Modal";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import "./social.css";

// ---------- Bloquear alguém ----------
// Abre pelo "⋯" do perfil da pessoa. O alvo chega pronto na loja
// (`bloqueioAberto`), fotografado no instante do toque — mesmo desenho
// do DenunciarModal.
//
// ---------- por que esta tela enumera o que vai acontecer ----------
// Bloquear é a única ação do social que DESFAZ coisa. A amizade e o
// seguir somem nos dois sentidos, e não voltam ao desbloquear — é a
// decisão registrada no supabase/bloqueio.sql, e é o tipo de efeito que
// ninguém adivinha lendo a palavra "bloquear".
//
// A lista abaixo não é aviso legal: é a diferença entre uma pessoa que
// escolheu e uma que descobriu depois que perdeu a conversa.
//
// ---------- e por que ela também diz o que NÃO acontece ----------
// Duas coisas que as pessoas assumem e que não são verdade aqui: o
// histórico da conversa fica (apagar seria destruir a metade do outro),
// e ninguém sai do grupo em comum. Prometer proteção que não existe é
// pior que não ter o recurso — quem confia nela para de tomar cuidado.
export default function BloquearModal() {
  const alvo = useStore((s) => s.bloqueioAberto);
  const fecharBloqueio = useStore((s) => s.fecharBloqueio);
  const bloquearPessoa = useStore((s) => s.bloquearPessoa);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [enviando, setEnviando] = useState(false);

  if (!alvo) return null;
  const nome = alvo.nome || "esta pessoa";

  const fechar = () => {
    if (enviando) return;
    fecharBloqueio();
  };

  const confirmar = async () => {
    const minha = guardaDeConta(useStore.getState);
    setEnviando(true);
    const deu = await bloquearPessoa(alvo.id);
    if (!minha()) return;
    if (deu) {
      mostrarToast(`${nome} foi bloqueado.`);
      fecharBloqueio();
      return;
    }
    // A fatia já mostrou o toast com o motivo. Aqui só devolve o botão,
    // para dar para tentar de novo sem fechar e reabrir.
    setEnviando(false);
  };

  return (
    <Modal onClose={fechar} className="pequeno" rotulo="Bloquear pessoa">
      <h2 className="display">Bloquear {nome}?</h2>

      <ul className="bloqueio-efeitos">
        <li>Vocês dois deixam de se ver: perfil, estante, posts e busca.</li>
        <li>
          A amizade e o seguir são desfeitos — e <strong>não voltam</strong> se você desbloquear
          depois.
        </li>
        <li>{nome} não recebe aviso nenhum.</li>
      </ul>

      <p className="bloqueio-ressalva">
        O histórico da conversa de vocês continua aí, e nenhum dos dois sai de grupo em comum —
        vocês só param de ver as mensagens um do outro.
      </p>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar} disabled={enviando}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn-primary danger"
          onClick={confirmar}
          disabled={enviando}
        >
          {enviando ? "Bloqueando…" : "Bloquear"}
        </button>
      </div>
    </Modal>
  );
}
