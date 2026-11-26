import { useStore } from "../store/useStore";
import { calarAvisoDeCapas, useAvisoDeCapas } from "../hooks/useAvisoDeCapas";
import { IconImagem } from "./Icons";

// ---------- capas faltando, avisadas onde a falta aparece ----------
// A busca automática de capas existe desde sempre, mas mora em Perfil ›
// Configurações › Seus dados, e quase ninguém vai lá procurar um botão.
// A falta aparece NA ESTANTE, como um mural de iniciais — e é aqui que o
// aviso faz sentido. Mesmo desenho da faixa de dicas; o ✕ some com ele
// neste aparelho, e o botão de Configurações continua lá.
export default function AvisoCapas() {
  const preencherCapas = useStore((s) => s.preencherCapas);
  // A regra (quantas faltam, se a busca está andando, se foi calado) mora
  // em hooks/useAvisoDeCapas.js: a `HomePage` lê a mesma para deixar a dica
  // esperar enquanto este aviso está no ar.
  const { estado, faltando, preenchendo } = useAvisoDeCapas();

  if (estado === "buscando")
    return (
      <div className="tipbar" role="status">
        <span>
          <IconImagem /> Procurando capas: {preenchendo.feitas} de {preenchendo.total}
        </span>
      </div>
    );
  if (estado !== "falta") return null;

  return (
    <div className="tipbar">
      <span>
        <IconImagem /> {faltando} obras estão sem capa.
      </span>
      <button type="button" className="tagchip" onClick={preencherCapas}>
        Buscar capas
      </button>
      <button
        type="button"
        className="tagchip"
        onClick={calarAvisoDeCapas}
        aria-label="Não avisar mais sobre capas"
        title="Não avisar mais sobre capas"
      >
        ✕
      </button>
    </div>
  );
}
