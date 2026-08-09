import { useEffect, useMemo, useRef, useState } from "react";
import { useCampos } from "../store/useCampos";
import { ABAS, STATUS } from "../lib/helpers";
import { estaArquivada } from "../lib/arquivo";
import { prefereMenosMovimento, haMaisAoLado } from "../lib/media";

// ---------- Abas da estante ----------
export default function Tabs() {
  const { aba, setAba, obras, secao, setSecao, mostrarArquivadas, viewMode } = useCampos(
    "aba",
    "setAba",
    "obras",
    "secao",
    "setSecao",
    "mostrarArquivadas",
    "viewMode"
  );

  // ---------- no Quadro, as abas de status são as colunas ----------
  // Mostrar as duas coisas é oferecer o mesmo controle duas vezes, e a
  // versão de cima estraga a de baixo: escolher "Em pausa" deixaria três
  // das quatro colunas vazias.
  //
  // Sobram `Todos` e `★ Favoritos`, que não são status — filtrar o
  // quadro por favorito continua fazendo sentido. Quem larga o filtro ao
  // entrar no quadro é o `ciclarView`, no uiSlice; sem isso a aba
  // ficaria ativa e invisível.
  const abas = useMemo(
    () => (viewMode === "kanban" ? ABAS.filter((t) => !STATUS[t.id]) : ABAS),
    [viewMode]
  );

  // Contava a lista crua, com as arquivadas dentro: "TODOS 7" em cima de
  // uma lista de 6, e "LENDO 3" mostrando 2. Aqui conta o mesmo conjunto
  // que a lista desenha — inclusive quando se está vendo o arquivo.
  const contaveis = useMemo(
    () => obras.filter((o) => (mostrarArquivadas ? estaArquivada(o) : !estaArquivada(o))),
    [obras, mostrarArquivadas]
  );

  const contar = (id) => {
    if (id === "todos") return contaveis.length;
    if (id === "favoritos") return contaveis.filter((o) => o.favorite).length;
    return contaveis.filter((o) => o.status === id).length;
  };

  // ---------- a aba escolhida precisa estar VISÍVEL ----------
  // A fileira rola de lado e, num celular de 360px, só três das seis
  // abas cabem. Como a aba fica guardada no localStorage, abrir o app
  // em "Em pausa" ou "Favoritos" mostrava a fileira no começo, sem
  // nenhuma aba marcada na tela — a lista vinha filtrada e nada dizia
  // por quê.
  //
  // `block: "nearest"` importa: a fileira é sticky no topo, e sem isso o
  // scrollIntoView arrastaria a PÁGINA junto.
  const fileira = useRef(null);
  useEffect(() => {
    const ativa = fileira.current && fileira.current.querySelector(".tab.active");
    if (!ativa || typeof ativa.scrollIntoView !== "function") return;
    ativa.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: prefereMenosMovimento() ? "auto" : "smooth",
    });
  }, [aba, secao]);

  // ---------- o esmaecido da ponta ----------
  // A faixa rola, mas rolagem sem barra não parece rolagem — parece
  // corte, e a aba escondida na borda fica inalcançável para quem não
  // adivinha que dá para arrastar. O degradê só aparece quando há
  // mesmo aba para o lado, e some ao chegar no fim.
  //
  // Quem responde a pergunta é `haMaisAoLado`, que é pura e tem teste:
  // em jsdom toda medida de rolagem é zero, e um teste que perguntasse
  // ao elemento passaria vazio sem nunca exercitar a conta.
  //
  // ---------- por que não basta escutar `scroll` ----------
  // A largura da faixa muda sem ninguém rolar nada, e o caso que pega é
  // a FONTE: o app carrega a Archivo do Google com `display=swap`, então
  // as abas nascem numa fonte de reserva e trocam para a definitiva
  // depois. A medição da montagem acontece ANTES da troca, e nenhum
  // evento avisa — o esmaecido ficava faltando (ou sobrando sobre uma
  // aba inteira) até alguém rolar ou virar o aparelho.
  //
  // O `ResizeObserver` pega isso e mais tudo o que muda o tamanho da
  // faixa sem passar pelo `resize` da janela. O `resize` fica só como
  // reserva para navegador sem ResizeObserver.
  const [temMais, setTemMais] = useState(false);
  useEffect(() => {
    const el = fileira.current;
    if (!el) return;
    const conferir = () => setTemMais(haMaisAoLado(el));
    conferir();

    el.addEventListener("scroll", conferir, { passive: true });
    window.addEventListener("resize", conferir);

    let observador = null;
    if (typeof ResizeObserver === "function") {
      observador = new ResizeObserver(conferir);
      observador.observe(el);
    }
    // Cinto e suspensório: o ResizeObserver não dispara quando o texto
    // muda de largura sem mudar a caixa, que é justamente o caso da
    // faixa rolável — o conteúdo cresce para dentro do transbordo.
    if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(conferir).catch(() => {});
    }

    return () => {
      el.removeEventListener("scroll", conferir);
      window.removeEventListener("resize", conferir);
      if (observador) observador.disconnect();
    };
    // as contagens mudam de largura ao ganhar um dígito, e aí a conta muda
  }, [contaveis.length, aba, secao]);

  // A fileira promete um painel para o leitor de tela: aria-controls
  // aponta para a lista de obras, que agora se identifica como tabpanel
  // (em Estante.jsx). Sem isso, o anúncio era "aba 1 de 5" e nada mais —
  // a pessoa não tinha como saber o que a aba controla.
  return (
    <div className="tabs" role="tablist" aria-label="Filtrar a estante" ref={fileira}>
      {abas.map((t) => (
        <button
          key={t.id}
          className={`tab ${secao === "lib" && aba === t.id ? "active" : ""}`}
          role="tab"
          aria-selected={secao === "lib" && aba === t.id}
          aria-controls="lista-obras"
          id={`aba-${t.id}`}
          data-tab={t.id}
          onClick={() => {
            if (secao !== "lib") setSecao("lib");
            setAba(t.id);
          }}
        >
          {t.label}
          <span className="count">{contar(t.id)}</span>
        </button>
      ))}
      {/* Mora aqui dentro, e não em volta, porque precisa ser `sticky`
          DENTRO do rolador para parar na borda visível — em volta, ele
          rolaria junto com as abas e ficaria preso ao fim da lista.
          `aria-hidden` porque isto é uma tablist: o leitor de tela conta
          as abas, e um filho a mais viraria "aba 7 de 7" sem existir. */}
      {temMais && <span className="tabs-fade" aria-hidden="true" />}
    </div>
  );
}
