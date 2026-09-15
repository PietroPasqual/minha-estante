import { useState } from "react";
import { temaAtual, aplicarTema } from "../../../lib/helpers";
import CabecalhoPainel from "./CabecalhoPainel";

// ---------- Painel: Aparência ----------
// O seletor de tema, e só ele. Grava na hora (`aplicarTema` escreve no
// aparelho e no `<html>`): tema é a única preferência daqui que a pessoa
// VÊ mudar ao tocar, e um botão de salvar depois disso seria pedir
// confirmação do que ela já está olhando.
export default function PainelAparencia() {
  const [tema, setTema] = useState(temaAtual());

  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Aparência" />

      <div className="field">
        {/* "Tema", e não "Aparência": o painel já se chama Aparência no
            `h2` logo acima, e o rótulo do grupo repetindo o título era a
            mesma palavra duas vezes a 30px de distância. */}
        <span className="rotulo-grupo" id="g-aparencia">
          Tema
        </span>
        <div className="chips" role="group" aria-labelledby="g-aparencia">
          <button
            type="button"
            className="chip"
            onClick={() => {
              const t = tema === "dark" ? "light" : "dark";
              aplicarTema(t);
              setTema(t);
            }}
          >
            {tema === "dark" ? "🌙 Tema escuro" : "☀️ Tema claro"}
          </button>
        </div>
      </div>
    </div>
  );
}
