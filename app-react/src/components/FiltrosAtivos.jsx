import { useLayoutEffect, useRef } from "react";
import { contarFiltros } from "../lib/filtros";
import { TIPOS } from "../lib/helpers";

export default function FiltrosAtivos({
  modelo,
  id = "tagbar",
  idBotaoFiltros = "filtros-estante",
}) {
  const barra = useRef(null);
  const removido = useRef(null);
  // O chip focado sai do DOM. Continua na barra sem perder a posição;
  // quando ela fica vazia, devolve o foco ao controle que abre os filtros.
  useLayoutEffect(() => {
    const origem = removido.current;
    removido.current = null;
    if (!origem || origem.botao.isConnected || document.activeElement !== document.body) return;
    const chips = barra.current?.querySelectorAll(".tagchip.on");
    const alvo = chips?.[Math.min(origem.indice, chips.length - 1)];
    (alvo || document.getElementById(idBotaoFiltros))?.focus();
  });
  const remover = (e, acao) => {
    const botao = e.currentTarget;
    if (document.activeElement === botao)
      removido.current = {
        botao,
        indice: Math.max(0, [...barra.current.querySelectorAll(".tagchip.on")].indexOf(botao)),
      };
    acao();
  };
  const {
    tagsAtivas,
    alternarTag,
    notaMin,
    setNotaMin,
    limparFiltros,
    filtroTipo,
    setFiltroTipo,
    busca,
    setBusca,
  } = modelo;
  const ativos = contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca });
  if (!ativos) return null;

  // Um chip por filtro ligado. O `✕` não é decoração: o chip inteiro é o
  // botão que desliga aquele filtro, e o nome acessível diz isso por
  // extenso — "Remover o filtro …" —, porque "mangá ✕" sozinho não
  // explica o que o toque vai fazer.
  const chip = (chave, rotulo, desligar) => (
    <button
      type="button"
      key={chave}
      className="tagchip on"
      onClick={(e) => remover(e, desligar)}
      aria-label={`Remover o filtro ${rotulo}`}
    >
      <span className="filtro-rotulo">{rotulo}</span> <span aria-hidden="true">✕</span>
    </button>
  );

  return (
    <div className="tagbar" id={id} ref={barra} aria-label="Filtros ativos">
      {busca.trim() && chip("busca", `"${busca.trim()}"`, () => setBusca(""))}
      {filtroTipo &&
        chip(
          "tipo",
          TIPOS[filtroTipo]?.label ||
            { leitura: "Leitura", video: "Vídeo" }[filtroTipo] ||
            filtroTipo,
          () => setFiltroTipo("")
        )}
      {tagsAtivas.map((t) => chip(`tag-${t}`, `#${t}`, () => alternarTag(t)))}
      {notaMin > 0 && chip("nota", `★ ${notaMin}+`, () => setNotaMin(0))}

      {/* Só com dois ou mais: com um filtro só, "limpar 1 filtro" é o
          mesmo toque que o ✕ do chip ao lado, com o dobro de palavras. */}
      {ativos > 1 && (
        <button
          type="button"
          className="tagchip tagchip-limpar"
          onClick={(e) => remover(e, limparFiltros)}
        >
          ✕ limpar {ativos} filtros
        </button>
      )}
    </div>
  );
}
