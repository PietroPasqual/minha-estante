import { useEffect, useId, useState } from "react";
import { useStore } from "../../store/useStore";
import { GUIA, PARTES_DO_GUIA } from "../../lib/guia";
import { acaoDoVerbete } from "../../lib/acoesDoGuia";
import Modal from "../../components/Modal";
import Segmentado from "../../components/Segmentado";
import { escrever } from "../../lib/armazenamento";
import { ICONE_GUIA } from "../../components/IconesGuia";
import { IconGuia } from "../../components/Icons";

// ---------- Guia da Estante ----------
// Uma parte por vez (ver PARTES_DO_GUIA): o Guia é tela de CONSULTA, e
// consulta começa pelo assunto. Os 29 verbetes num grid só pediam uma
// rolagem longa para achar um.
export default function GuiaModal() {
  const fecharGuia = useStore((s) => s.fecharGuia);
  // Só o que decide se o botão do Sortear aparece. Assinar a estante
  // inteira redesenharia o Guia a cada capítulo marcado — o mesmo
  // cuidado da Tipbar.
  const temFila = useStore((s) => s.obras.some((o) => o.status === "comecar"));
  const [parte, setParte] = useState(PARTES_DO_GUIA[0].id);
  const idPainel = useId();

  useEffect(() => {
    escrever("estante:guia-v1", "1"); // não abre sozinho de novo
    const onKey = (e) => e.key === "Escape" && fecharGuia();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fecharGuia]);

  const estado = { obras: temFila ? [{ status: "comecar" }] : [] };
  const verbetes = GUIA.filter((g) => g.parte === parte);

  // Fecha antes: a ação pode abrir outro modal (Pastas, Estatísticas, a
  // roleta), e dois empilhados deixariam o Guia por cima
  // do lugar para onde ele mandou.
  const ir = (acao) => {
    fecharGuia();
    acao.fazer(useStore.getState());
  };

  return (
    <Modal onClose={fecharGuia} className="medio" rotulo="Guia da Estante">
      {/* O mesmo ícone do botão "Guia" do cabeçalho, como os outros modais
          (o dado do Sortear, as barras de Estatísticas). O emoji ❔ é um
          ponto de interrogação BRANCO: no tema claro ele saía cinza e
          apagado ao lado de um título em tinta cheia. */}
      <h2 className="display">
        <IconGuia aria-hidden="true" /> Guia da Estante
      </h2>
      {/* Sem "Comece por aqui" próprio: os primeiros passos são do
          OnboardingInicial, e repeti-los aqui empilhava duas listas
          iguais na primeira visita. */}
      <Segmentado
        className="guia-partes"
        como="tablist"
        rotulo="Partes do Guia"
        idPainel={idPainel}
        opcoes={PARTES_DO_GUIA}
        valor={parte}
        onChange={setParte}
      />
      <div className="guia-grid" id={idPainel} role="tabpanel">
        {verbetes.map((g) => {
          const Icone = ICONE_GUIA[g.nome];
          const acao = acaoDoVerbete(g.nome, estado);
          return (
            <div className="achv" key={g.nome}>
              <span className="emo">
                <Icone />
              </span>
              <span className="guia-texto">
                <span className="nm">{g.nome}</span>
                <span className="ds">{g.desc}</span>
                {/* `<details>` e não um botão com estado: abre pelo
                    teclado, o leitor de tela anuncia aberto/fechado e o
                    "achar na página" do navegador encontra o texto
                    mesmo fechado. */}
                {(g.mais || g.seNao) && (
                  <details className="guia-mais">
                    <summary>{g.seNao && !g.mais ? "Se não funcionar" : "Mais"}</summary>
                    {g.mais && <span className="ds">{g.mais}</span>}
                    {g.seNao && <span className="guia-senao">{g.seNao}</span>}
                  </details>
                )}
              </span>
              {acao && (
                <button type="button" className="tagchip guia-ir" onClick={() => ir(acao)}>
                  {acao.rotulo}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {/* `fixa`: a 360px a saída ficava no fim de uma rolagem longa. Ver
          .modal-actions.fixa no CSS. */}
      <div className="modal-actions fixa">
        <button type="button" className="btn-primary" onClick={fecharGuia}>
          Entendi
        </button>
      </div>
    </Modal>
  );
}
