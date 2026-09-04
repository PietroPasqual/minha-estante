import { useId, useRef } from "react";
import { motion } from "motion/react";
import { prefereMenosMovimento } from "../lib/media";

// ---------- Grupo segmentado ----------
// Duas a quatro opções que se excluem, com o indicador do escolhido
// deslizando de uma para a outra em vez de saltar.
//
// Ele existe para acabar com três formas diferentes da MESMA escolha
// espalhadas pelo app: o `<select>` de ordenação e o de tipo de mídia na
// `Toolbar`, o botão que CICLA o modo de visualização (lista → grade →
// compacto → lista, sem caminho direto de lista para compacto) e os
// pares de botão do Perfil. Nenhum dos três diz de relance quantas
// opções existem nem qual está valendo.
//
// ---------- `radiogroup` ou `tablist`, e a diferença importa ----------
// Não é enfeite de acessibilidade: os dois papéis prometem coisas
// diferentes ao leitor de tela. `tablist` promete que existe um PAINEL
// por opção, identificado por `aria-controls` — usar isso para o filtro
// de ordenação faria o leitor anunciar painéis que não existem.
// `radiogroup` é a escolha certa quando o que muda é o conteúdo da mesma
// região, e é o padrão aqui.
//
// Os dois compartilham a navegação por seta e o `tabindex` rotativo: o
// grupo inteiro é UMA parada do Tab, e dentro dele as setas andam. É o
// que os dois papéis pedem, e é o que um punhado de `<button>` soltos
// não faz.
//
// ---------- o indicador ----------
// `layoutId` do Motion: um elemento só, que o Motion move entre as
// posições em vez de desenhar um por opção e trocar a opacidade. Sem
// isso o "deslizar" vira um cross-fade, que é outra coisa.
//
// O `useId` é o que impede dois `Segmentado` na mesma tela de brigarem
// pelo mesmo `layoutId` — dois grupos com o mesmo id fariam o indicador
// de um voar para dentro do outro.
//
// Quem pediu menos movimento recebe o indicador direto na posição nova.
// A mudança de estado continua ACONTECENDO e continua visível (a
// inversão de tinta e papel do `.on` não depende de animação nenhuma) —
// o que some é o caminho até ela.
export default function Segmentado({
  opcoes,
  valor,
  onChange,
  rotulo,
  como = "radiogroup",
  className = "",
  idPainel,
}) {
  const id = useId();
  const fileira = useRef(null);
  const ehAba = como === "tablist";
  const parado = prefereMenosMovimento();

  // ---------- as setas andam, e a escolha acompanha ----------
  // Num `radiogroup` mover o foco JÁ escolhe: é o que o padrão da
  // plataforma faz, e é o que quem usa leitor de tela espera. Num
  // `tablist` de ativação automática vale o mesmo. Circular nas pontas
  // porque o grupo tem no máximo quatro itens e parar na borda faz a
  // pessoa perguntar se o controle travou.
  const noTeclado = (e) => {
    const andar = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const extremo = { Home: 0, End: opcoes.length - 1 }[e.key];
    if (andar === undefined && extremo === undefined) return;
    e.preventDefault();

    const atual = opcoes.findIndex((o) => o.id === valor);
    const alvo =
      extremo !== undefined
        ? extremo
        : (Math.max(atual, 0) + andar + opcoes.length) % opcoes.length;

    onChange(opcoes[alvo].id);
    // O foco precisa SEGUIR a escolha: sem isto a próxima seta parte de
    // onde o foco ficou, e não de onde a marca está — as duas coisas
    // andam separadas e a terceira seta pula uma opção.
    fileira.current?.querySelectorAll("button")[alvo]?.focus();
  };

  return (
    <div
      className={`segmentado ${className}`.trim()}
      ref={fileira}
      role={como}
      aria-label={rotulo}
      onKeyDown={noTeclado}
    >
      {opcoes.map((o) => {
        const marcado = o.id === valor;
        return (
          <button
            type="button"
            key={o.id}
            className={`seg-item ${marcado ? "on" : ""}`}
            role={ehAba ? "tab" : "radio"}
            {...(ehAba ? { "aria-selected": marcado } : { "aria-checked": marcado })}
            {...(ehAba && idPainel ? { "aria-controls": idPainel } : {})}
            // Uma parada de Tab para o grupo inteiro: só o escolhido é
            // alcançável de fora, e dentro dele as setas mandam.
            tabIndex={marcado ? 0 : -1}
            onClick={() => onChange(o.id)}
            title={o.titulo}
          >
            {marcado && (
              <motion.span
                className="seg-marca"
                layoutId={`seg-${id}`}
                aria-hidden="true"
                transition={
                  parado ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 40 }
                }
              />
            )}
            {/* O ícone é decoração quando há rótulo ao lado: sem
                `aria-hidden` o nome acessível do botão viraria "▦ Grade"
                — ou, quando o rótulo some por largura, só o glifo. É o
                mesmo cuidado que a `Toolbar` já registra nos dela. */}
            {o.ico && (
              <span className="seg-ico" aria-hidden="true">
                {o.ico}
              </span>
            )}
            <span className="seg-txt">{o.rotulo}</span>
            {o.conta !== undefined && <span className="seg-conta">{o.conta}</span>}
          </button>
        );
      })}
    </div>
  );
}
