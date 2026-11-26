import type { ReactTestInstance } from "react-test-renderer";

// ---------- todo elemento tocável tem nome (Passo 14e, ADR 0052) ----------
// O leitor de tela anuncia um botão pelo nome: o `accessibilityLabel`, ou o
// texto que ele contém. Um botão cujo único conteúdo é um ícone, ou uma roda
// de carregamento, fica sem nome — e a pessoa ouve só "botão" (ADR 0050).
// Esta varredura percorre a árvore desenhada e devolve o que ficou sem
// nome: os papéis que se tocam e os campos de texto.
const PAPEIS_TOCAVEIS = new Set([
  "button",
  "link",
  "checkbox",
  "radio",
  "switch",
  "tab",
  "togglebutton",
  "menuitem",
  "adjustable",
]);

const HOSPEDEIROS_DE_TEXTO = new Set(["Text", "RCTText"]);
const CAMPOS = new Set(["TextInput", "RCTSinglelineTextInputView", "RCTMultilineTextInputView"]);

// O texto que um elemento contém, como o leitor de tela o juntaria.
function textoDe(no: ReactTestInstance | string): string {
  if (typeof no === "string") return no;
  return no.children.map(textoDe).join("");
}

// O rótulo, quando existe, toma o lugar do texto — mesmo em branco: um
// rótulo de espaços faz o leitor de tela não dizer nada.
function nomeDe(no: ReactTestInstance): string {
  const props = no.props as Record<string, unknown>;
  const rotulo = props.accessibilityLabel ?? props["aria-label"];
  if (typeof rotulo === "string") return rotulo.trim();
  return textoDe(no).trim();
}

// Escondido do leitor de tela: não precisa de nome, porque não é anunciado.
// Nos DOIS sistemas — o `accessibilityElementsHidden` é só do iOS, e o
// `importantForAccessibility`, só do Android; o `aria-hidden` vale nos dois.
function escondido(no: ReactTestInstance): boolean {
  const props = no.props as Record<string, unknown>;
  if (props["aria-hidden"] === true) return true;
  return (
    props.accessibilityElementsHidden === true &&
    props.importantForAccessibility === "no-hide-descendants"
  );
}

// Uma tela vazia (um componente que devolve `null`, um `renderHook`) não
// tem raiz, e não tem nada a anunciar.
export function semNome(raiz: ReactTestInstance | null | undefined): string[] {
  const achados: string[] = [];
  if (!raiz) return achados;
  const visitar = (no: ReactTestInstance | string) => {
    if (typeof no === "string" || escondido(no)) return;
    if (typeof no.type === "string") {
      const props = no.props as Record<string, unknown>;
      const papel = (props.accessibilityRole ?? props.role) as string | undefined;
      const campo = CAMPOS.has(no.type);
      if ((papel && PAPEIS_TOCAVEIS.has(papel)) || campo) {
        if (!nomeDe(no)) achados.push(campo ? "campo de texto" : `${papel} (${no.type})`);
      }
      if (HOSPEDEIROS_DE_TEXTO.has(no.type)) return;
    }
    no.children.forEach(visitar);
  };
  visitar(raiz);
  return achados;
}
