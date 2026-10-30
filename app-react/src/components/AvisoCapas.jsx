import { useMemo, useState } from "react";
import { useStore } from "../store/useStore";
import { semCapa } from "../lib/capas";
import { IconImagem } from "./Icons";
import { escrever, ler } from "../lib/armazenamento";

// A partir de quantas obras sem capa o aviso aparece. Uma ou duas é o
// normal de quem acabou de cadastrar à mão; a partir de três a estante
// já parece um mural de iniciais.
const MINIMO = 3;
const CHAVE = "estante:aviso-capas-off";

// ---------- capas faltando, avisadas onde a falta aparece ----------
// A busca automática de capas existe desde sempre, mas mora em Perfil ›
// Configurações › Seus dados, e quase ninguém vai lá procurar um botão.
// A falta aparece NA ESTANTE, como um mural de iniciais — e é aqui que o
// aviso faz sentido. Mesmo desenho da faixa de dicas; o ✕ some com ele
// neste aparelho, e o botão de Configurações continua lá.
export default function AvisoCapas() {
  const obras = useStore((s) => s.obras);
  const capasQuebradas = useStore((s) => s.capasQuebradas);
  const preenchendo = useStore((s) => s.preenchendoCapas);
  const preencherCapas = useStore((s) => s.preencherCapas);
  const [oculto, setOculto] = useState(() => ler(CHAVE) === "1");
  const faltando = useMemo(() => semCapa(obras, capasQuebradas).length, [obras, capasQuebradas]);

  if (oculto) return null;
  if (preenchendo)
    return (
      <div className="tipbar" role="status">
        <span>
          <IconImagem /> Procurando capas: {preenchendo.feitas} de {preenchendo.total}
        </span>
      </div>
    );
  if (faltando < MINIMO) return null;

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
        onClick={() => {
          escrever(CHAVE, "1");
          setOculto(true);
        }}
        aria-label="Não avisar mais sobre capas"
        title="Não avisar mais sobre capas"
      >
        ✕
      </button>
    </div>
  );
}
