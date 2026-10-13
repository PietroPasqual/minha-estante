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
// ---------- e quando o navegador reabre mesmo assim ----------
// Fotografado de novo pelo usuário em 13/10, no campo Pasta do formulário:
// "quando clica no botão sem pasta ela [deveria fechar] de volta", e só
// fechava tocando fora. No Chromium daqui o `preventDefault` continua
// bastando; no celular dele, não — a ordem entre dispensar e reativar
// depende da versão do navegador, e o conserto acima apostava numa ordem.
//
// Agora a decisão não depende dela: o toque no controle aberto registra
// a INTENÇÃO de fechar. O `click` que fecha o gesto é cancelado (é ele
// que reativa o botão), e por alguns quadros, se a lista estiver aberta,
// ela é fechada. Fechar por script só tem um jeito que funciona: trocar
// a `appearance` e voltar (medido no Chromium 141: `blur()`, mover o
// foco e `disabled` deixam a lista aberta). O Chromium fecha a lista
// sempre que a `appearance` muda — é regra dele, para a lista não ficar
// oscilando entre os dois desenhos.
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

// Quanto tempo depois de o dedo SAIR da tela a lista ainda pode reabrir
// sozinha. Conta do `pointerup`, e não do `pointerdown`: contada do
// início, um toque segurado por ~0,4s esgotava a janela antes de o dedo
// sair, e a reabertura (que vem no fim do gesto) escapava — achado da
// revisão de 13/10, medido numa página que simula o navegador que reabre.
const JANELA_MS = 400;

// O select que a pessoa mandou fechar, se o dedo ainda está na tela, até
// quando vigiar depois que ele sai, e o quadro agendado.
let fechando = null;
let segurando = false;
let ate = 0;
let quadro = 0;

export function fecharLista(select) {
  select.style.appearance = "auto";
  // ler o layout força o navegador a aplicar a troca antes de desfazê-la
  void select.offsetWidth;
  select.style.appearance = "";
}

function vigiar(win) {
  quadro = 0;
  if (!fechando) return;
  if (aberto(fechando)) fecharLista(fechando);
  if (segurando || win.performance.now() < ate)
    quadro = win.requestAnimationFrame(() => vigiar(win));
  else fechando = null;
}

export function ligarFecharSelectNoToque(doc = document) {
  if (ligado) return; // StrictMode monta duas vezes em desenvolvimento
  ligado = true;
  const win = doc.defaultView || window;

  doc.addEventListener(
    "pointerdown",
    (e) => {
      // todo gesto novo começa do zero: tocar de novo para REABRIR logo
      // depois de fechar não pode ser desfeito pela janela anterior — e
      // isso vale também para o mouse (aparelho com tela de toque E
      // mouse): sem zerar aqui, o clique do mouse que reabre o select
      // dentro da janela seria cancelado (achado do Codex no PR #347)
      fechando = null;
      segurando = false;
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
      if (!select.matches(":open")) return;
      e.preventDefault();
      fechando = select;
      segurando = true;
      if (!quadro) quadro = win.requestAnimationFrame(() => vigiar(win));
    },
    true
  );

  // O dedo saiu (ou o toque virou rolagem): a janela começa agora.
  const soltou = () => {
    if (!fechando) return;
    segurando = false;
    ate = win.performance.now() + JANELA_MS;
  };
  doc.addEventListener("pointerup", soltou, true);
  doc.addEventListener("pointercancel", soltou, true);

  // O `click` do mesmo gesto é o que reativa o botão e reabre a lista.
  // Cancelado só quando o toque foi no controle ABERTO (`fechando`).
  doc.addEventListener(
    "click",
    (e) => {
      if (!fechando || typeof e.target?.closest !== "function") return;
      if (e.target.closest("select") !== fechando || e.target.closest("option")) return;
      e.preventDefault();
      e.stopPropagation();
      soltou();
      if (aberto(fechando)) fecharLista(fechando);
    },
    true
  );
}

const aberto = (select) => seletorSuportado(select) && select.matches(":open");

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
  fechando = null;
  segurando = false;
  ate = 0;
  quadro = 0;
}
