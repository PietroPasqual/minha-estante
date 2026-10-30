import { useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import Estrelas from "../../components/Estrelas";
import { LIMITE_RESENHA } from "../../lib/resenhas";
import { encontrarPalavrao, censurar } from "../../lib/moderacao";
import { podePublicarResultado } from "../../lib/resultado-gravacao";
import "./historico.css";

// ---------- terminou: nota e resenha num passo só ----------
// Chegar ao fim de uma obra é o momento de maior vontade de dizer o que
// achou — e a nota morava no formulário de edição, a resenha dentro de
// ⋯ → Histórico. Duas telas, nenhuma oferecida na hora. Este passo abre
// pelo "Dar nota" do aviso de fim e grava as duas coisas juntas.
//
// Tudo é opcional: só a nota, só a resenha, ou nada ("Agora não").
export default function ConclusaoModal() {
  const obraAberta = useStore((s) => s.conclusaoObra);
  const fechar = useStore((s) => s.fecharConclusao);
  const salvarCampos = useStore((s) => s.salvarCampos);
  const salvarResenha = useStore((s) => s.salvarResenha);
  const definirObras = useStore((s) => s.definirObras);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const obra =
    useStore((s) => obraAberta && s.obras.find((o) => o.id === obraAberta.id)) || obraAberta;

  const [nota, setNota] = useState(obra?.rating ?? null);
  const [texto, setTexto] = useState(obra?.resenha || "");
  const [spoiler, setSpoiler] = useState(!!obra?.resenha_spoiler);
  const [salvando, setSalvando] = useState(false);
  if (!obra) return null;

  const salvar = async () => {
    const limpo = texto.trim();
    const palavrao = limpo && encontrarPalavrao(limpo);
    if (palavrao) {
      mostrarToast(`Revise o texto: "${censurar(palavrao)}" não é permitido.`);
      return;
    }
    setSalvando(true);
    try {
      if (nota !== (obra.rating ?? null)) {
        const s = useStore.getState();
        definirObras(s.obras.map((o) => (o.id === obra.id ? { ...o, rating: nota } : o)));
        await salvarCampos(obra.id, { rating: nota }, "nota");
      }
      if (limpo && (limpo !== (obra.resenha || "") || spoiler !== !!obra.resenha_spoiler)) {
        const r = await salvarResenha(obra.id, { resenha: limpo, resenha_spoiler: spoiler });
        if (!podePublicarResultado(r)) return;
      }
      fechar();
      mostrarToast("Guardado. Obrigado por contar!");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal onClose={fechar} className="pequeno" rotulo="Dar nota e resenha">
      <h2 className="display">🏁 {obra.name}</h2>
      <div className="field">
        <span className="rotulo-grupo" id="g-conclusao-nota">
          Sua nota
        </span>
        <Estrelas valor={nota} onChange={setNota} rotuladoPor="g-conclusao-nota" />
      </div>
      <div className="field">
        <label htmlFor="conclusao-resenha">
          Resenha <span className="label-hint">(opcional)</span>
        </label>
        <textarea
          id="conclusao-resenha"
          rows={4}
          maxLength={LIMITE_RESENHA}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="O que você achou?"
        />
        <label className="conclusao-spoiler">
          <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} />{" "}
          Contém spoiler
        </label>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar}>
          Agora não
        </button>
        <button type="button" className="btn-primary" onClick={salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </Modal>
  );
}
