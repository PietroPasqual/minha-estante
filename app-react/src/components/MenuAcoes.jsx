import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useTeclasDeMenu } from "../hooks/useTeclasDeMenu";

// ---------- O "⋯" de um item, e o primeiro do social ----------
// A estante tinha um menu desses desde sempre (o "⋯ Mais" da Toolbar),
// mas ele nasceu colado nela: estado, efeito de fechar ao tocar fora e
// marcação, tudo dentro do Toolbar.jsx.
//
// As denúncias precisavam do mesmo menu em três telas do social, e a
// escolha era copiar o bloco três vezes ou extrair uma vez. Aqui está a
// extração — as CLASSES continuam as mesmas (`menu-wrap`, `menu-lista`),
// que é o que faz os dois menus continuarem sendo o mesmo objeto aos
// olhos de quem usa.
//
// O Toolbar NÃO foi reescrito para usar isto. Ele tem um caso que este
// componente não tem (o `display: none` acima de 1200px, com todo o
// raciocínio do rail escrito lá) e mexer nele para "unificar" seria
// arriscar uma tela que funciona por causa de outra que está nascendo.
//
// ---------- por que o menu, e não um botão "Denunciar" no card ----------
// Pedido do brief, e é o certo: um botão vermelho em cada cartão põe a
// denúncia no mesmo nível de curtir e comentar. Denunciar é raro e
// pesado — mora atrás de um toque a mais, como em qualquer rede.

/**
 * @param {{
 *   rotulo: string,
 *   children: React.ReactNode,
 *   className?: string,
 * }} props
 */
export default function MenuAcoes({ rotulo, children, className = "" }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  const lista = useRef(null);
  const id = useId();

  // Fecha ao tocar fora. `pointerdown` e não `click`: no celular o
  // `click` só chega depois do `touchend`, e o menu ficava aberto
  // durante a rolagem que começou fora dele.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => {
      if (caixa.current && !caixa.current.contains(e.target)) setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  // Setas, Home, End e Escape. O Escape morava aqui em cima, sozinho: um
  // menu que fecha com Escape mas não anda com as setas cumpre metade do
  // que o `role="menu"` promete.
  const fechar = useCallback(() => setAberto(false), []);
  useTeclasDeMenu(lista, aberto, fechar);

  return (
    <span className={`menu-wrap ${className}`} ref={caixa}>
      <button
        type="button"
        className={`menu-acoes-botao ${aberto ? "on" : ""}`}
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-controls={aberto ? id : undefined}
        title={rotulo}
      >
        {/* O glifo é TEXTO, e sem o `aria-hidden` o nome acessível do
            botão vira "⋯" — o mesmo tropeço que a Toolbar já tinha
            documentado. Escondido o glifo, o nome cai no `title`. */}
        <span aria-hidden="true">⋯</span>
        <span className="sr-only">{rotulo}</span>
      </button>

      {aberto && (
        <div className="menu-lista" role="menu" id={id} ref={lista} aria-label={rotulo}>
          {/* ---------- quem fecha o menu é o item, não a caixa ----------
              A primeira versão punha um `onClick` no `div role="menu"`,
              e o lint reprovou com razão: um `div` com clique não
              responde ao teclado, então quem navega por Tab e Enter
              escolhia o item e o menu ficava aberto — atrás do modal
              que acabou de abrir.

              Envolvendo o `onClick` de cada filho, o fechamento anda
              junto da ação de verdade, que é um `button` e já responde
              a Enter e Espaço de graça. */}
          {/* ---------- `role="menuitem"` é o que o `role="menu"` exige ----
              Sem ele o leitor de tela anuncia "menu" e não encontra item
              nenhum dentro — e é também o que o `useTeclasDeMenu`
              procura para saber por onde andar. Vai no `cloneElement`
              que já existia para o fechamento, e não na chamada de cada
              tela, para nenhum menu novo nascer sem. */}
          {Children.map(children, (filho) =>
            isValidElement(filho) && typeof filho.props.onClick === "function"
              ? cloneElement(filho, {
                  role: "menuitem",
                  onClick: (e) => {
                    setAberto(false);
                    filho.props.onClick(e);
                  },
                })
              : filho
          )}
        </div>
      )}
    </span>
  );
}
