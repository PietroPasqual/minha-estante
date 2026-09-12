import { useEffect, useRef, useState } from "react";
import { IconLivroAberto } from "../../components/Icons";
import { useStore } from "../../store/useStore";
import BotaoJanelinha from "./BotaoJanelinha";
import ConteudoSessao from "./ConteudoSessao";
import "./sessao.css";

// ---------- a sessão continua visível depois de sair do foco ----------
// Sair do Modo Foco não encerra a sessão: o cronômetro segue, e sem
// nada na tela a pessoa perderia de vista que ele está correndo. Daí a
// janela flutuante, que acompanha a navegação interna inteira.
//
// Ela é do SITE, e não do sistema: nada de janela sobre outros apps nem
// de API experimental. O que existe em todo navegador é uma caixa
// `position: fixed` — e é o que ela é.
//
// ---------- por que a posição é presa à janela ----------
// Ela é arrastável e a posição fica guardada no aparelho. Uma posição
// gravada num celular deitado vira uma posição FORA da tela em pé, e
// uma janela invisível não tem como ser trazida de volta. Por isso todo
// caminho — arrastar, restaurar do armazenamento, redimensionar,
// minimizar — passa pelo mesmo aperto contra os limites da janela.

function PainelFlutuante({ obra, agora }) {
  const painel = useStore((s) => s.painelSessao);
  const atualizarPainel = useStore((s) => s.atualizarPainelSessao);
  const abrirFoco = useStore((s) => s.abrirModoFoco);
  const alternarPausa = useStore((s) => s.alternarPausaSessao);
  const voltarParaLeitura = useStore((s) => s.voltarParaLeitura);
  const pedirEncerrar = useStore((s) => s.pedirEncerrarSessao);
  const sessao = useStore((s) => s.sessaoLeitura);
  const caixa = useRef(null);
  const arraste = useRef(null);
  const [posicao, setPosicao] = useState({ x: painel.x, y: painel.y });
  const posicaoAtual = useRef(posicao);

  const limitar = (x, y) => {
    const largura = caixa.current?.offsetWidth || (painel.minimizado ? 58 : 290);
    const altura = caixa.current?.offsetHeight || (painel.minimizado ? 58 : 150);
    const margem = 10;
    // ---------- o que ocupa a borda de baixo ----------
    // No celular, a BottomNav E o `+`. No PC, só o respiro. Sem esta
    // reserva o painel encosta na navegação e cobre o botão que a pessoa
    // ia apertar.
    //
    // ---------- a conta do celular, inteira ----------
    // Ela era 86, virou 98 quando o rótulo voltou a aparecer sob os
    // ícones (a fileira foi de 52 para 64px), e mesmo assim continuava
    // errada: 98 limpa a NAVEGAÇÃO e não o `+`, que flutua por cima
    // dela. Medido no `index.css`, a partir da borda de baixo:
    //
    //   navegação      0 →  64px
    //   o `+`         92 → 154px   (`bottom: 92px`, 62px de lado)
    //
    // O painel tem `z-index: 44` e o `+` tem 40, então o painel fica POR
    // CIMA dele — e num telefone de 360px o painel mede 340px de largura,
    // ou seja, atravessa a tela e não tem como desviar de lado. Com 98 de
    // reserva, ele cobria o `+` inteiro.
    //
    // 164 é o topo do `+` mais 10px de folga. O custo é que o painel para
    // 66px mais alto também no Perfil e no Social, onde o `+` não existe;
    // a alternativa era a reserva depender da seção aberta, e uma janela
    // que muda de área útil ao trocar de tela é pior que 66px.
    //
    // A parte da área segura vem do CSS, e não de um número aqui: só o
    // navegador sabe quanto a barra de gestos ocupa, e ele muda com a
    // orientação.
    const celular = window.innerWidth <= 559;
    const seguraBaixo =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--altura-segura-baixo")
      ) || 0;
    const reservaInferior = (celular ? 164 : 12) + seguraBaixo;

    // ---------- e o que ocupa a borda da esquerda ----------
    // No PC, o rail. Ele é `position: fixed` com `z-index: var(--z-tabs)`
    // (30) e o painel tem 44, então o painel se desenha POR CIMA dos três
    // caminhos do app — arrastá-lo para a esquerda tapava a navegação
    // inteira, e ela não tem outro lugar de onde ser alcançada.
    //
    // A reserva é lida do CSS (`--rail-reserva`), e não escrita aqui: ela
    // é constante de propósito, e é o que mantém a página parada quando a
    // tira recolhe. Duplicar o número seria a sétima cópia de uma medida
    // que já tem dono.
    const railVisivel = !celular && window.innerWidth >= 1200;
    const reservaEsquerda = railVisivel
      ? Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue("--rail-reserva")
        ) || 0
      : 0;
    const minX = reservaEsquerda + margem;

    return {
      x: Math.min(Math.max(minX, x), Math.max(minX, window.innerWidth - largura - margem)),
      y: Math.min(
        Math.max(margem, y),
        Math.max(margem, window.innerHeight - altura - reservaInferior)
      ),
    };
  };

  const garantirPosicao = () => {
    const largura = caixa.current?.offsetWidth || (painel.minimizado ? 58 : 290);
    const altura = caixa.current?.offsetHeight || (painel.minimizado ? 58 : 150);
    const inicial = {
      x: posicao.x ?? window.innerWidth - largura - 16,
      // O `limitar` logo abaixo é quem manda; este é só o palpite de
      // onde ele nasce. No celular ele nasce já acima do `+` para não
      // "pular" de lugar no primeiro desenho.
      y: posicao.y ?? window.innerHeight - altura - (window.innerWidth <= 559 ? 164 : 16),
    };
    const segura = limitar(inicial.x, inicial.y);
    posicaoAtual.current = segura;
    setPosicao(segura);
    atualizarPainel(segura);
  };

  useEffect(() => {
    garantirPosicao();
    const redimensionar = () => garantirPosicao();
    window.addEventListener("resize", redimensionar);
    return () => window.removeEventListener("resize", redimensionar);
    // A posição é recalculada quando o tamanho visual do painel muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [painel.minimizado]);

  const iniciarArraste = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arraste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, origem: posicao };
  };
  const mover = (e) => {
    const atual = arraste.current;
    if (!atual || atual.id !== e.pointerId) return;
    const nova = limitar(
      atual.origem.x + e.clientX - atual.x,
      atual.origem.y + e.clientY - atual.y
    );
    posicaoAtual.current = nova;
    setPosicao(nova);
  };
  const terminar = (e) => {
    if (arraste.current?.id !== e.pointerId) return;
    arraste.current = null;
    atualizarPainel(posicaoAtual.current);
  };
  const moverTeclado = (e) => {
    const delta = e.shiftKey ? 24 : 8;
    const direcoes = {
      ArrowLeft: [-delta, 0],
      ArrowRight: [delta, 0],
      ArrowUp: [0, -delta],
      ArrowDown: [0, delta],
    };
    if (!direcoes[e.key]) return;
    e.preventDefault();
    const [dx, dy] = direcoes[e.key];
    const nova = limitar(posicao.x + dx, posicao.y + dy);
    posicaoAtual.current = nova;
    setPosicao(nova);
    atualizarPainel(nova);
  };

  if (!sessao || (sessao.obraId && !obra)) return null;
  return (
    <aside
      ref={caixa}
      className={`sessao-painel ${painel.minimizado ? "minimizado" : ""}`}
      style={{ left: posicao.x ?? 16, top: posicao.y ?? 16 }}
      aria-label="Sessão de leitura em andamento"
    >
      <button
        type="button"
        className="sessao-arrastar"
        aria-label="Mover painel da sessão"
        title="Arraste ou use as setas para mover"
        onPointerDown={iniciarArraste}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
        onKeyDown={moverTeclado}
      >
        ⠿
      </button>
      {painel.minimizado ? (
        <button
          type="button"
          className="sessao-bolha"
          onClick={() => atualizarPainel({ minimizado: false })}
          aria-label="Expandir sessão de leitura"
        >
          <IconLivroAberto />
        </button>
      ) : (
        <>
          <div className="sessao-painel-conteudo">
            <ConteudoSessao obra={obra} agora={agora} compacto />
          </div>
          <div className="sessao-painel-acoes">
            <button type="button" onClick={abrirFoco}>
              Expandir
            </button>
            <button
              type="button"
              onClick={sessao.estado === "intervalo" ? voltarParaLeitura : alternarPausa}
            >
              {sessao.estado === "lendo" ? "Pausar" : "Retomar"}
            </button>
            {/* O painel já é a sessão "fora do foco"; a janelinha é o
                passo seguinte, fora da ABA. Aqui ele é só o símbolo: a
                fileira tem quatro botões numa caixa de 290px. */}
            <BotaoJanelinha compacto />
            <button type="button" onClick={() => atualizarPainel({ minimizado: true })}>
              Minimizar
            </button>
            <button type="button" className="danger" onClick={pedirEncerrar}>
              Encerrar
            </button>
          </div>
        </>
      )}
    </aside>
  );
}

export default PainelFlutuante;
