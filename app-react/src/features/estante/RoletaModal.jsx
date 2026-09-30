import { useEffect, useMemo, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { sortearComPeso, motivoDe } from "../../lib/roleta";
import { prefereMenosMovimento } from "../../lib/media";
import Modal from "../../components/Modal";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { IconDado } from "../../components/Icons";
import "./roleta.css";

// sorteio com peso: favoritas, nota alta e obras atrasadas aparecem mais
const sortear = (lista) => sortearComPeso(lista);

// ---------- Roleta ----------
// Sorteia uma obra da Fila (status `comecar`) — e só dela: Dropado,
// Em pausa e o resto não entram no sorteio. Faz um suspense curto trocando
// nomes antes de revelar — a não ser que o aparelho peça menos animação.
export default function RoletaModal() {
  const { fecharRoleta, setAba } = useCampos("fecharRoleta", "setAba");
  const obras = useObrasAtivas();

  const fila = useMemo(() => obras.filter((o) => o.status === "comecar"), [obras]);
  const [escolhida, setEscolhida] = useState(null);
  const [girando, setGirando] = useState(true);
  const [previa, setPrevia] = useState(null);

  useEffect(() => {
    if (!fila.length) {
      setGirando(false);
      return;
    }

    const reduzMovimento = prefereMenosMovimento();
    const revelar = () => {
      setEscolhida(sortear(fila));
      setGirando(false);
    };

    if (reduzMovimento || fila.length === 1) {
      revelar();
      return;
    }

    const t = setInterval(() => setPrevia(sortear(fila)), 90);
    const fim = setTimeout(() => {
      clearInterval(t);
      revelar();
    }, 900);
    return () => {
      clearInterval(t);
      clearTimeout(fim);
    };
  }, [fila]);

  const mostrada = escolhida || previa;

  return (
    <Modal onClose={fecharRoleta} className="roll-modal" rotulo="Sorteio de leitura">
      <h2 className="display">
        <IconDado /> O destino escolheu:
      </h2>

      {!fila.length ? (
        <p className="con-vazio">
          Sua Fila está vazia. Marque algumas obras como <strong>Fila</strong> para sortear entre
          elas.
        </p>
      ) : (
        <div>
          {mostrada?.cover_url ? (
            <img className="roll-cover" src={mostrada.cover_url} alt="" />
          ) : (
            <div className="roll-cover cover-ph display">
              {(mostrada?.name || "?")[0].toUpperCase()}
            </div>
          )}
          <div className={`roll-name display ${girando ? "girando" : ""}`}>{mostrada?.name}</div>
          {escolhida && <div className="roll-motivo">{motivoDe(escolhida)}</div>}
          {escolhida && (
            <div className="roll-meta mono">
              {tipoDe(escolhida).label} · {tipoDe(escolhida).unidade} {fmtChap(escolhida.chapter)}
              {escolhida.last_chapter ? ` de ${fmtChap(escolhida.last_chapter)}` : ""}
            </div>
          )}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fecharRoleta}>
          Fechar
        </button>
        {fila.length > 1 && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setGirando(true);
              setTimeout(() => {
                setEscolhida(sortear(fila));
                setGirando(false);
              }, 300);
            }}
          >
            Sortear de novo
          </button>
        )}
        {escolhida && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setAba("comecar");
              fecharRoleta();
            }}
          >
            Ver na estante
          </button>
        )}
      </div>
    </Modal>
  );
}
