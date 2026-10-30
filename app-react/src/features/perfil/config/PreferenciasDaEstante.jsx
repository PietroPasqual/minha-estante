import { useState } from "react";
import { escrever, ler, remover } from "../../../lib/armazenamento";

const CHAVE_DICAS = "estante:dicas-off";
const CHAVE_ABA = "estante:aba-inicial";

// "Lembrar" é a ausência da escolha: o app abre na última aba usada
// (`estante:tab`), como sempre fez. As outras fixam uma aba.
const ABERTURAS = [
  ["", "Última aba usada"],
  ["lendo", "Sempre em Lendo"],
  ["todos", "Sempre em Todos"],
];

// ---------- duas preferências da estante, neste aparelho ----------
// As dicas: o ✕ da Tipbar desligava para sempre, sem caminho de volta.
// Aqui elas religam — a Tipbar lê a mesma chave ao montar.
//
// A aba de abertura: quem tem trezentas obras finalizadas quer cair
// direto em Lendo, e não na estante inteira. O `uiSlice` lê esta chave
// antes da última aba usada.
export default function PreferenciasDaEstante() {
  const [dicas, setDicas] = useState(() => ler(CHAVE_DICAS) !== "1");
  const [abertura, setAbertura] = useState(() => ler(CHAVE_ABA) || "");

  const alternarDicas = () => {
    const ligar = !dicas;
    if (ligar) remover(CHAVE_DICAS);
    else escrever(CHAVE_DICAS, "1");
    setDicas(ligar);
  };

  const escolherAbertura = (id) => {
    if (id) escrever(CHAVE_ABA, id);
    else remover(CHAVE_ABA);
    setAbertura(id);
  };

  return (
    <>
      <div className="field">
        <span className="rotulo-grupo" id="g-dicas">
          Dicas na estante
        </span>
        <div className="chips" role="group" aria-labelledby="g-dicas">
          <button
            type="button"
            className={`chip ${dicas ? "on" : ""}`}
            aria-pressed={dicas}
            onClick={alternarDicas}
          >
            Mostrar dicas no topo da estante
          </button>
        </div>
      </div>

      <div className="field">
        <span className="rotulo-grupo" id="g-aba-inicial">
          Ao abrir o app
        </span>
        <div className="chips grade-3" role="group" aria-labelledby="g-aba-inicial">
          {ABERTURAS.map(([id, rotulo]) => (
            <button
              key={id || "lembrar"}
              type="button"
              className={`chip ${abertura === id ? "on" : ""}`}
              aria-pressed={abertura === id}
              onClick={() => escolherAbertura(id)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
