// ---------- tocar de novo no <select> tem de FECHAR a lista ----------
// Fotografado pelo usuário no celular: "quando eu abro não consigo
// fechar, somente clicando fora".
//
// A causa é o `appearance: base-select` (ver o @supports no index.css).
// Com ele a lista deixa de ser a janelinha do sistema e vira um popover
// ancorado no controle. No MOUSE o navegador alterna certo; no TOQUE,
// não: o toque no gatilho dispensa o popover e ATIVA o botão no mesmo
// gesto, e a reabertura acontece no mesmo quadro. O olho só vê "não
// fecha".
//
// Medido no Chromium 141, com toque de verdade pelo CDP (o clique de
// mouse não reproduz — foi por isso que passou na primeira medição):
//
//   com mouse:  1o toque abre, 2o FECHA
//   com toque:  1o toque abre, 2o continua aberto
//
// Um `preventDefault` no `pointerdown` de um select JÁ ABERTO tira a
// reativação do caminho e deixa a dispensa acontecer sozinha. Medido
// depois: abre, fecha no 2o toque, reabre no 3o.
//
// O que este arquivo NÃO faz, de propósito: abrir, escolher, navegar com
// teclado, fechar no Escape ou no toque fora. Tudo isso é nativo e foi
// medido funcionando — inclusive escolher com o dedo, que muda o valor,
// dispara um `change` só e fecha. Reimplementar qualquer uma dessas
// partes seria trocar comportamento pronto por código nosso.
//
// Fica em `capture` e no documento porque o alvo do `pointerdown` sobre
// um select em `base-select` é o botão interno que o navegador cria, e
// não o `<select>`: só um ouvinte delegado, subindo pela árvore com o
// `closest`, pega os cinco selects do app sem que nenhum precise saber
// disso.
let ligado = false;

export function ligarFecharSelectNoToque(doc = document) {
  if (ligado) return; // StrictMode monta duas vezes em desenvolvimento
  ligado = true;

  doc.addEventListener(
    "pointerdown",
    (e) => {
      // só toque: no mouse o navegador já alterna certo, e mexer ali
      // seria consertar o que não está quebrado
      if (e.pointerType === "mouse") return;
      const alvo = e.target;
      if (!alvo || typeof alvo.closest !== "function") return;
      // ---------- a opção também mora dentro do <select> ----------
      // A primeira versão não tinha esta linha, e o `preventDefault`
      // cancelava o toque NA OPÇÃO: a lista abria, fechava e reabria
      // certo, mas escolher parou de funcionar — valor intacto, nenhum
      // `change`, lista aberta. Medido antes de sair daqui.
      if (alvo.closest("option")) return;
      const select = alvo.closest("select");
      // `:open` não existe em navegador sem `base-select` — e ali o
      // defeito também não existe, então sair é o certo
      if (!select || !seletorSuportado(select)) return;
      if (select.matches(":open")) e.preventDefault();
    },
    true
  );
}

// `matches(":open")` lança em navegador que não conhece o seletor, e uma
// exceção num ouvinte de `pointerdown` mataria o gesto inteiro.
function seletorSuportado(el) {
  try {
    el.matches(":open");
    return true;
  } catch {
    return false;
  }
}

// só para o teste conseguir montar de novo num documento limpo
export function _reiniciar() {
  ligado = false;
}
