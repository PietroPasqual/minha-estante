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
//
// Excluída a pasta, este componente some com ela e o foco cairia no
// <body>; quem o usa diz para onde ele vai, pelo `aoExcluir`.
export default function ExcluirPasta({ nome, compacto = false, aoExcluir }) {
  const { obras, colecoes, colecaoOcupada, excluirPasta } = useCampos(
    "obras",
    "colecoes",
    "colecaoOcupada",
    "excluirPasta"
  );
  const [confirmando, setConfirmando] = useState(false);
  // O que a confirmação dizia quando a pessoa confirmou. Excluindo, as
  // obras saem da pasta na tela antes de o servidor responder, e a
  // contagem ao vivo trocaria "As 2 obras dela continuam…" por "Ela está
  // vazia." bem ao lado do "Excluindo…" (revisão do PR #348).
  const [excluindo, setExcluindo] = useState(null);
  const gatilho = useRef(null);
  const cancelar = useRef(null);
  const voltarFoco = useRef(false);
  const idPainel = useId();
  // Também liga numa publicação em voo da mesma pasta: aí só o botão de
  // excluir espera, sem fingir que uma exclusão está acontecendo.
  const ocupada = colecaoOcupada.has(nome);
  const vivo = {
    quantidade: obras.filter((o) => o.serie === nome).length,
    publicada: ["link", "perfil"].includes(
      (colecoes || []).find((c) => c.nome === nome)?.visibilidade
    ),
  };
  const { quantidade, publicada } = excluindo || vivo;

  useEffect(() => {
    if (confirmando) cancelar.current?.focus();
    else if (voltarFoco.current) {
      voltarFoco.current = false;
      gatilho.current?.focus();
    }
  }, [confirmando]);

  const fechar = () => {
    if (excluindo) return;
    voltarFoco.current = true;
    setConfirmando(false);
  };
  const confirmar = async () => {
    if (excluindo || ocupada) return;
    setExcluindo(vivo);
    const resultado = await excluirPasta(nome);
    setExcluindo(null);
    if (!resultado?.ok) return;
    // em geral o componente já sumiu com a pasta; se não, não fica aberto
    setConfirmando(false);
    aoExcluir?.();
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
              aria-disabled={excluindo ? true : undefined}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="con-btn perigo"
              onClick={confirmar}
              onKeyDown={teclaEscape}
              aria-disabled={excluindo || ocupada ? true : undefined}
            >
              {excluindo ? "Excluindo…" : "Excluir pasta"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
