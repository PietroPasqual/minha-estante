import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { GUIA } from "../../lib/guia";
import Modal from "../../components/Modal";
import { escrever } from "../../lib/armazenamento";
import { ICONE_GUIA } from "../../components/IconesGuia";
import { IconGuia } from "../../components/Icons";

// ---------- Guia da Estante ----------
export default function GuiaModal() {
  const fecharGuia = useStore((s) => s.fecharGuia);

  useEffect(() => {
    escrever("estante:guia-v1", "1"); // não abre sozinho de novo
    const onKey = (e) => e.key === "Escape" && fecharGuia();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fecharGuia]);

  return (
    <Modal onClose={fecharGuia} className="medio" rotulo="Guia da Estante">
      {/* O mesmo ícone do botão "Guia" do cabeçalho, como os outros modais
          (o dado do Sortear, as barras de Estatísticas). O emoji ❔ é um
          ponto de interrogação BRANCO: no tema claro ele saía cinza e
          apagado ao lado de um título em tinta cheia. */}
      <h2 className="display">
        <IconGuia aria-hidden="true" /> Guia da Estante
      </h2>
      <div className="guia-grid">
        {GUIA.map((g) => {
          const Icone = ICONE_GUIA[g.nome];
          return (
            <div className="achv" key={g.nome}>
              <span className="emo">
                <Icone />
              </span>
              <span>
                <span className="nm">{g.nome}</span>
                <br />
                <span className="ds">{g.desc}</span>
              </span>
            </div>
          );
        })}
      </div>
      {/* `fixa`: são 25 verbetes, e a 360px a saída ficava no fim de uma
          rolagem longa. Ver .modal-actions.fixa no CSS. */}
      <div className="modal-actions fixa">
        <button type="button" className="btn-primary" onClick={fecharGuia}>
          Entendi
        </button>
      </div>
    </Modal>
  );
}
