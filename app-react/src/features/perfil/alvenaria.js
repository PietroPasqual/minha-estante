import { useCallback, useRef } from "react";

/* ============================================================
   Alvenaria: o painel do Perfil sem buracos
   ============================================================
   O painel de duas colunas do PC (perfil.css, a partir de 1200px) é uma
   grade de fileiras COMPARTILHADAS: a fileira tem a altura do cartão
   mais alto dela, e o vizinho mais baixo fica com o resto em branco.
   Medido a 1440px, com uma estante comum:

     - Diário (~520px) ao lado de Favoritos (~240px): ~280px de vazio
       debaixo de Favoritos, antes de Amigos;
     - o No ar atravessa três fileiras, e a grade reparte a sobra dele
       igualmente entre elas: Título, Lendo agora e Obra da vez ficavam
       a ~100px um do outro, contra os 36px do resto da tela.

   CSS sozinho não resolve sem trocar a ordem. `columns` lê coluna a
   coluna (o perfil.css já descartou isso: "Amigos" acabaria acima dos
   números), e a grade não tem como saber em qual fileira pôr a sobra de
   quem atravessa várias.

   ---------- como ----------
   A grade passa a ter fileiras de poucos pixels e nenhum vão; cada item
   atravessa quantas fileiras precisar para caber a altura dele mais o
   vão. O posicionamento automático é o mesmo de antes — o esparso, sem
   `dense` —, e o cursor dele nunca volta: um cartão nunca fica mais
   acima que o anterior. A leitura em Z continua sendo a sequência de
   `ordem_modulos`; o que some é só o vazio.

   Sem `ResizeObserver` (navegador velho, ou os testes em jsdom) nada
   disto liga, e a grade é a de antes: com os buracos, mas inteira. */

// O painel só existe a partir daqui: o número é o do perfil.css.
const PAINEL = "(min-width: 1200px)";
// Avisa o CSS que as fileiras miúdas estão valendo.
const ATRIBUTO = "data-alvenaria";
// O Firefox para de criar fileiras de grade nas 10.000 linhas. Com 2px
// por fileira isso dá 20.000px de painel — e, se um dia passar, o passo
// cresce em vez de a grade estourar e empilhar os últimos cartões.
const FILEIRAS_MAX = 9000;
const PASSO_MIN = 2;

/** Quantas fileiras de `passo` px cabem a altura do item mais o vão. */
export function fileiras(altura, vao, passo) {
  return Math.max(1, Math.ceil((altura + vao) / passo));
}

/**
 * Os itens de grade de verdade. Um filho com `display: contents` não tem
 * caixa: quem vira item são os filhos dele — é assim que a zona do
 * Acervo deixa os cartões dela entrarem na mesma grade da identidade.
 */
function itensDaGrade(caixa, estiloDe, itens = []) {
  for (const filho of caixa.children) {
    if (estiloDe(filho).display === "contents") itensDaGrade(filho, estiloDe, itens);
    else itens.push(filho);
  }
  return itens;
}

/**
 * Liga a alvenaria na grade e devolve quem desliga.
 * @param {HTMLElement} grade
 * @param {Window & typeof globalThis} [janela]  trocada nos testes: o jsdom não tem `ResizeObserver`
 */
export function ligarAlvenaria(grade, janela = window) {
  if (typeof janela.ResizeObserver !== "function" || typeof janela.matchMedia !== "function") {
    return () => {};
  }
  const painel = janela.matchMedia(PAINEL);
  const estiloDe = (el) => janela.getComputedStyle(el);
  /** @type {HTMLElement[]} */
  let itens = [];

  // Mudar a fileira de um item muda onde ele fica, nunca o tamanho dele
  // (a grade é `align-items: start` e a coluna não muda de largura).
  // Por isso dá para escrever direto na resposta do observador, antes da
  // pintura, sem ele entrar em ciclo — e o cartão que abre não chega a
  // aparecer por cima do de baixo nem por um quadro.
  const redimensionar = new janela.ResizeObserver(assentar);

  // Só interessa cartão entrando ou saindo da grade, não cada letra que
  // muda dentro dele: o resto o `ResizeObserver` já vê pelo tamanho.
  const mutacoes = new janela.MutationObserver((registros) => {
    const naGrade = registros.some(
      (r) => r.target === grade || estiloDe(r.target).display === "contents"
    );
    if (naGrade) assentar();
  });

  function largar(item) {
    redimensionar.unobserve(item);
    item.style.removeProperty("grid-row");
  }

  function soltar() {
    grade.removeAttribute(ATRIBUTO);
    grade.style.removeProperty("--passo-alvenaria");
    itens.forEach(largar);
    itens = [];
  }

  function assentar() {
    if (!painel.matches) {
      soltar();
      return;
    }

    // Quem entrou e quem saiu desde a última vez: um cartão que carrega
    // os dados depois (Destaques, Depoimentos) nasce sem fileira nenhuma.
    const agora = itensDaGrade(grade, estiloDe);
    for (const item of itens) if (!agora.includes(item)) largar(item);
    for (const item of agora) if (!itens.includes(item)) redimensionar.observe(item);
    itens = agora;

    // Mede tudo antes de escrever qualquer coisa: intercalar leitura e
    // escrita obrigaria o navegador a refazer o leiaute a cada cartão.
    const vao = parseFloat(estiloDe(grade).getPropertyValue("--vao-alvenaria")) || 0;
    const alturas = itens.map((item) => {
      const { marginTop, marginBottom } = estiloDe(item);
      return item.offsetHeight + (parseFloat(marginTop) || 0) + (parseFloat(marginBottom) || 0);
    });
    const total = alturas.reduce((soma, altura) => soma + altura + vao, 0);
    const passo = Math.max(PASSO_MIN, Math.ceil(total / FILEIRAS_MAX));

    grade.style.setProperty("--passo-alvenaria", `${passo}px`);
    grade.setAttribute(ATRIBUTO, "");
    itens.forEach((item, i) => {
      item.style.gridRow = `span ${fileiras(alturas[i], vao, passo)}`;
    });
  }

  mutacoes.observe(grade, { childList: true, subtree: true });
  painel.addEventListener("change", assentar);
  assentar();

  return () => {
    painel.removeEventListener("change", assentar);
    mutacoes.disconnect();
    soltar();
    redimensionar.disconnect();
  };
}

/**
 * A alvenaria como `ref` de callback: liga quando a grade entra na tela
 * e desliga quando ela sai. Presa ao elemento, e não a um efeito de
 * montagem, ela acompanha até uma grade que o React troque por outra.
 */
export function useAlvenaria() {
  const desligar = useRef(/** @type {null | (() => void)} */ (null));
  return useCallback((/** @type {HTMLElement | null} */ grade) => {
    if (desligar.current) desligar.current();
    desligar.current = grade ? ligarAlvenaria(grade) : null;
  }, []);
}
