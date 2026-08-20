import { useEffect, useRef, useState } from "react";

// ---------- Um seletor desenhado pelo app ----------
// O Título usava `<select>`, e o `<select>` tem uma parte que não é do
// app: a lista que abre é desenhada pelo SISTEMA. No Windows ela vem azul
// e clara mesmo no tema escuro; no Android vem a folha cinza com bolinhas
// de rádio. O `appearance: base-select` resolveria isso pelo CSS — o app
// já tem essas regras e elas funcionam —, mas é recurso muito novo, e num
// navegador sem suporte o `@supports` cai fora e volta a lista do
// sistema. Foi o que o dono fotografou, no PC e no celular.
//
// ---------- o que se perde, e o que foi refeito à mão ----------
// Trocar `<select>` por `div` joga fora acessibilidade que vinha pronta.
// Por isso este componente não é uma lista de botões: ele declara
// `role="listbox"` com `role="option"` e `aria-selected`, e refaz o
// teclado que o `<select>` dava de graça — setas, Home, End, Enter,
// Espaço e Escape. Sem isso, quem navega por teclado perderia o controle
// inteiro, e "ficou bonito" não paga esse preço.
//
// O que NÃO foi refeito é a busca por digitação (apertar "c" pular para
// "Colecionador"). É a única coisa do `<select>` que ficou para trás, e
// está escrito aqui para quem for mexer saber que é falta conhecida.
export default function Escolha({ valor, opcoes, aoEscolher, rotulo, desabilitado = false }) {
  const [aberto, setAberto] = useState(false);
  // Índice em foco enquanto navega pelo teclado. Nasce no valor atual,
  // como no `<select>`: abrir a lista já deixa a escolha de agora sob o
  // cursor, em vez de mandar a pessoa descer do topo toda vez.
  const [foco, setFoco] = useState(() => Math.max(0, opcoes.indexOf(valor)));
  const caixaRef = useRef(null);
  const listaRef = useRef(null);

  // ---------- fechar ao tocar fora ----------
  // `mousedown`, e não `click`: no clique o alvo já pode ter saído da
  // árvore, e aí o `contains` responde "não está dentro" para um toque
  // que ERA dentro. `touchstart` junto porque no celular não há mouse.
  useEffect(() => {
    if (!aberto) return;
    const foraDaqui = (e) => {
      if (caixaRef.current && !caixaRef.current.contains(e.target)) setAberto(false);
    };
    document.addEventListener("mousedown", foraDaqui);
    document.addEventListener("touchstart", foraDaqui);
    return () => {
      document.removeEventListener("mousedown", foraDaqui);
      document.removeEventListener("touchstart", foraDaqui);
    };
  }, [aberto]);

  // Foco no item certo ao abrir: sem isto o teclado continuaria no botão
  // e as setas rolariam a página em vez de andar pela lista.
  useEffect(() => {
    if (!aberto) return;
    const alvo = listaRef.current?.children[foco];
    alvo?.focus();
  }, [aberto, foco]);

  // Sem uma guarda de `desabilitado` aqui: quem impede é o `disabled` do
  // próprio <button>, que nem emite o clique. Uma segunda checagem no JS
  // seria linha que nenhuma entrada alcança — o teste de mutação
  // confirmou que apagá-la não muda caso nenhum.
  const abrir = () => {
    setFoco(Math.max(0, opcoes.indexOf(valor)));
    setAberto(true);
  };

  const escolher = (opcao) => {
    setAberto(false);
    if (opcao !== valor) aoEscolher(opcao);
  };

  const noTeclado = (e) => {
    const ultimo = opcoes.length - 1;
    // O `preventDefault` é o que impede a página de rolar junto com a
    // seta — sem ele a lista anda e o fundo anda também.
    const anda = (i) => {
      e.preventDefault();
      setFoco(Math.min(ultimo, Math.max(0, i)));
    };
    if (e.key === "ArrowDown") return anda(foco + 1);
    if (e.key === "ArrowUp") return anda(foco - 1);
    if (e.key === "Home") return anda(0);
    if (e.key === "End") return anda(ultimo);
    if (e.key === "Escape") return setAberto(false);
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      escolher(opcoes[foco]);
    }
  };

  return (
    <div className="escolha" ref={caixaRef}>
      <button
        type="button"
        className="escolha-botao"
        onClick={() => (aberto ? setAberto(false) : abrir())}
        disabled={desabilitado}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label={rotulo}
      >
        <span className="escolha-valor">{valor}</span>
        <span className="escolha-seta" aria-hidden="true">
          ▾
        </span>
      </button>

      {aberto && (
        // `tabIndex={-1}` na caixa: um `role="listbox"` precisa ser
        // focável, mas não pela tecla Tab — quem entra na ordem do Tab é
        // a opção em foco, logo abaixo.
        <div
          className="escolha-lista"
          role="listbox"
          aria-label={rotulo}
          ref={listaRef}
          style={{ zIndex: "var(--z-overlay)" }}
          tabIndex={-1}
        >
          {opcoes.map((o, i) => (
            <div
              key={o}
              role="option"
              aria-selected={o === valor}
              className={`escolha-opcao ${o === valor ? "atual" : ""}`}
              // A lista usa overflow para as reticências. A altura mínima
              // acompanha a linha explícita para a fonte não ser cortada.
              style={{ lineHeight: 1.4, minHeight: "calc(1em * 1.4 + 20px)" }}
              // Só o item em foco fica alcançável pelo Tab: é assim que
              // um listbox se comporta, e é o que evita que a tecla
              // percorra os quarenta títulos um por um.
              tabIndex={i === foco ? 0 : -1}
              // O teclado fica AQUI, e não na caixa de fora: a opção é
              // quem tem o foco, então é dela que o evento nasce. Nas
              // duas ele funcionaria (o evento sobe), mas só assim cada
              // elemento clicável tem também um caminho de teclado — que
              // é o que o `jsx-a11y` cobra, e com razão.
              onKeyDown={noTeclado}
              onClick={() => escolher(o)}
              onMouseEnter={() => setFoco(i)}
            >
              {o}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
