import { useState } from "react";

// ---------- Esconde o texto de uma resenha marcada como spoiler ----------
// Só entra em jogo na resenha de OUTRA pessoa — a sua própria você já
// sabe o que escreveu, não faz sentido borrar para você mesmo. Quem
// decide isso é quem chama, não este componente.
export default function SpoilerBlur({ children }) {
  const [revelado, setRevelado] = useState(false);

  if (revelado) return children;

  // `div[role=button]` e não `<button>`: o conteúdo por trás é um `<p>`
  // (a linha da resenha), e `<p>` dentro de `<button>` é conteúdo de
  // fluxo que o modelo do elemento não aceita. O teclado ganha o mesmo
  // tratamento que um botão real teria.
  const revelar = () => setRevelado(true);
  return (
    <div
      role="button"
      tabIndex={0}
      className="spoiler-blur"
      onClick={revelar}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          revelar();
        }
      }}
    >
      <span className="spoiler-blur-texto" aria-hidden="true">
        {children}
      </span>
      <span className="spoiler-blur-aviso">⚠ Contém spoiler — toque para ver</span>
    </div>
  );
}
