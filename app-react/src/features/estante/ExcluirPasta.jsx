import { useEffect, useId, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { IconLixeira } from "../../components/Icons";

// ---------- Excluir uma pasta, com a confirmação no lugar ----------
// O mesmo botão mora na tela da pasta e na janela Pastas. Ele devolve
// dois irmãos (o gatilho e, aberto, a confirmação) para o pai arrumar
// os dois na linha dele: no cabeçalho da pasta e na linha da lista, a
// confirmação ocupa a linha de baixo inteira.
//
// A confirmação diz o que acontece com as obras ANTES de acontecer:
// elas continuam na estante, sem pasta. Quem lê "excluir pasta" teme
// perder o que está dentro, e é isso que a frase responde.
//
// O foco vai para o Cancelar ao abrir — o lado seguro — e volta ao
// gatilho ao cancelar. O Escape fecha só a confirmação: na janela
// Pastas, sem parar a propagação, ele fecharia a janela inteira.
export default function ExcluirPasta({ nome, compacto = false }) {
  const { obras, colecoes, colecaoOcupada, excluirPasta } = useCampos(
    "obras",
    "colecoes",
    "colecaoOcupada",
    "excluirPasta"
  );
  const [confirmando, setConfirmando] = useState(false);
  const gatilho = useRef(null);
  const cancelar = useRef(null);
  const voltarFoco = useRef(false);
  const idPainel = useId();
  const ocupada = colecaoOcupada.has(nome);
  const quantidade = obras.filter((o) => o.serie === nome).length;
  const visibilidade = (colecoes || []).find((c) => c.nome === nome)?.visibilidade;
  const publicada = visibilidade === "link" || visibilidade === "perfil";

  useEffect(() => {
    if (confirmando) cancelar.current?.focus();
    else if (voltarFoco.current) {
      voltarFoco.current = false;
      gatilho.current?.focus();
    }
  }, [confirmando]);

  const fechar = () => {
    if (ocupada) return;
    voltarFoco.current = true;
    setConfirmando(false);
  };
  const teclaEscape = (e) => {
    if (e.key !== "Escape" || !confirmando) return;
    e.preventDefault();
    e.stopPropagation();
    fechar();
  };

  return (
    <>
      <button
        type="button"
        ref={gatilho}
        className={`pasta-excluir-botao${compacto ? " compacto" : ""}`}
        onClick={() => (confirmando ? fechar() : setConfirmando(true))}
        onKeyDown={teclaEscape}
        aria-expanded={confirmando}
        aria-controls={confirmando ? idPainel : undefined}
        aria-label={compacto ? `Excluir pasta ${nome}` : undefined}
        title={compacto ? `Excluir pasta ${nome}` : undefined}
      >
        <IconLixeira aria-hidden="true" />
        {!compacto && "Excluir pasta"}
      </button>
      {confirmando && (
        <div className="pasta-excluir-confirma" id={idPainel}>
          <p>
            <strong>Excluir a pasta “{nome}”?</strong>{" "}
            {quantidade === 0
              ? "Ela está vazia."
              : quantidade === 1
                ? "A obra dela continua na estante, sem pasta."
                : `As ${quantidade} obras dela continuam na estante, sem pasta.`}
            {publicada && " A lista publicada sai do ar."}
          </p>
          {/* Cancelar antes e os dois `con-btn`: é o par do "Apagar conta" */}
          <div className="pasta-excluir-acoes">
            <button
              type="button"
              ref={cancelar}
              className="con-btn"
              onClick={fechar}
              onKeyDown={teclaEscape}
              aria-disabled={ocupada || undefined}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="con-btn perigo"
              onClick={() => !ocupada && excluirPasta(nome)}
              onKeyDown={teclaEscape}
              aria-disabled={ocupada || undefined}
            >
              {ocupada ? "Excluindo…" : "Excluir pasta"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
