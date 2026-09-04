import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "../store/useStore";
import { useTelaLarga } from "../hooks/useTelaLarga";
import PaletaComandos from "../components/PaletaComandos";
import Masthead from "../components/Masthead";
import RailNav from "../components/RailNav";
import Tabs from "../components/Tabs";
import TabsSocial from "../components/TabsSocial";
import BottomNav from "../components/BottomNav";
import Toolbar from "../features/estante/Toolbar";
import Estante from "../features/estante/Estante";
import MetaBar from "../features/estante/MetaBar";
import BarraSelecao from "../features/estante/BarraSelecao";
import Tagbar from "../components/Tagbar";
import Tipbar from "../components/Tipbar";
import { adiar } from "../lib/adiado";

// ---------- as outras seções são baixadas quando abertas ----------
// Social, Em alta, Perfil e as telas de amigo só pesam quando alguém as
// abre (o Suspense segura por um instante, uma vez por visita).
//
// Medido no build: o JS inicial caiu de 249,5 kB para 186,1 kB (80,3 →
// 62,0 gzip) e o CSS de 94,0 para 81,0 kB (18,2 → 16,3 gzip). O CSS cai
// junto porque o `perfil.css` viaja no pedaço do Perfil.
//
// `EstanteAmigo` e `PerfilAmigo` entram na conta mesmo sendo pequenos:
// eles são desenhados POR CIMA da seção e só se alcança tocando num
// amigo, que é ainda mais raro que abrir o social.
//
// A estante NÃO entra: é a seção mais pesada e agora também a de
// entrada, então adiá-la só trocaria uma espera por outra.
//
// O `FeedCard` era o quinto adiado daqui. Saiu por segurança — o porquê
// está em uiSlice.js, junto do `secao`. O arquivo continua no
// repositório: religar é devolver esta linha e o ramo lá embaixo.
const Social = lazy(() => adiar(() => import("../features/social/Social")));
const EmAlta = lazy(() => adiar(() => import("../features/alta/EmAlta")));
const EstanteAmigo = lazy(() => adiar(() => import("../features/social/EstanteAmigo")));
const PerfilAmigo = lazy(() => adiar(() => import("../features/social/PerfilAmigo")));
const Perfil = lazy(() => adiar(() => import("../features/perfil/Perfil")));

// ---------- Página principal ----------
// Cada seção mostra a sua própria barra e só ela: as abas da estante
// (`Tabs`) na estante, as sociais (`TabsSocial`) no social, nenhuma no
// Perfil. Chegar ao social pelo PC é o botão do `Masthead`.
export default function HomePage() {
  // seletores por campo: assinar a loja inteira fazia a página (e tudo
  // abaixo dela) redesenhar a cada tecla digitada na busca
  const secao = useStore((s) => s.secao);
  const abaSocial = useStore((s) => s.abaSocial);
  const amigoAberto = useStore((s) => s.amigoAberto);
  const amigoPerfilAberto = useStore((s) => s.amigoPerfilAberto);
  const chatAberto = useStore((s) => s.chatAberto);
  const selecionando = useStore((s) => s.selecionadas.length > 0);
  // A largura do rail é uma variável de CSS, e ela precisa valer para o
  // recuo do conteúdo, para a sangria do cabeçalho e para o próprio
  // rail. Por isso a classe fica no `#app-view`, que é o ancestral dos
  // três — não no rail.
  const railRecolhido = useStore((s) => s.railRecolhido);

  // ---------- a paleta de comandos (⌘K) ----------
  // Estado local, e não na loja: nada fora desta página precisa saber se
  // ela está aberta, e pôr na loja faria todo assinante redesenhar a cada
  // abertura.
  //
  // `useTelaLarga` decide o MONTAR, não só o mostrar: escondida por CSS
  // ela continuaria assinando `obras` e redesenhando junto no celular,
  // para nunca aparecer — que é o motivo de o hook existir.
  const telaLarga = useTelaLarga();
  const [paletaAberta, setPaletaAberta] = useState(false);
  const fecharPaleta = useCallback(() => setPaletaAberta(false), []);

  useEffect(() => {
    if (!telaLarga) return undefined;

    const onKey = (e) => {
      // Ctrl/⌘+K é o atalho que essas paletas ensinaram a esperar. O
      // `metaKey` cobre o Mac e o `ctrlKey` o resto, sem `navigator`.
      const comModificador = (e.ctrlKey || e.metaKey) && !e.altKey;
      const ehK = comModificador && (e.key === "k" || e.key === "K");

      // ---------- por que a `/` precisa de porteiro e o ⌘K não ----------
      // `/` é um caractere: dentro de um campo ela é o que a pessoa quis
      // digitar. Abrir a paleta ali roubaria a tecla da busca, do nome da
      // obra e do chat — e a barra sumiria do texto, sem explicação.
      const alvo = e.target;
      const digitando =
        alvo &&
        (alvo.tagName === "INPUT" ||
          alvo.tagName === "TEXTAREA" ||
          alvo.tagName === "SELECT" ||
          alvo.isContentEditable);
      const ehBarra = e.key === "/" && !digitando && !comModificador;

      if (!ehK && !ehBarra) return;
      // o ⌘K do navegador (barra de endereços, no Firefox) e a `/` de
      // busca rápida perdem para a paleta enquanto o app está na frente
      e.preventDefault();
      setPaletaAberta((antes) => !antes);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [telaLarga]);

  // ---------- pular para o conteúdo ----------
  // Quem navega por teclado passava pelo rail inteiro (ou pelo cabeçalho)
  // antes de chegar ao que veio ver — e de novo a cada troca de tela. É a
  // peça mais básica de acessibilidade, e era a que faltava.
  const conteudo = useRef(null);

  // `preventDefault` e foco à mão, em vez de deixar o `#conteudo` do href
  // trabalhar sozinho. Dois motivos, e o segundo é daqui:
  //
  // 1. Nem todo navegador move o foco ao seguir uma âncora — só o rolar é
  //    universal. Com `tabIndex={-1}` no destino a maioria move, mas
  //    "a maioria" não serve para a peça que existe para quem não usa
  //    mouse.
  // 2. O `#conteudo` gruda na URL, e a camada de rota (hooks/useRota.js)
  //    carrega o `location.hash` em toda entrada que empilha. Um toque no
  //    atalho deixaria `#conteudo` colado em cada endereço da visita.
  const pularParaConteudo = (e) => {
    e.preventDefault();
    conteudo.current?.focus();
    conteudo.current?.scrollIntoView?.();
  };

  // Trocar de seção manda o foco para o `<main>`. Sem isto o teclado
  // continua de onde estava — num botão de menu que já não descreve a
  // tela —, e o leitor de tela não anuncia que a página inteira mudou.
  //
  // Guardado pelo valor ANTERIOR: focar na montagem roubaria o foco de
  // quem acabou de abrir o app, sem ninguém ter navegado para lugar
  // nenhum.
  const secaoAnterior = useRef(secao);
  useEffect(() => {
    if (secaoAnterior.current === secao) return;
    secaoAnterior.current = secao;
    conteudo.current?.focus();
  }, [secao]);

  // uma conversa aberta é a única tela que ocupa a altura toda da janela:
  // o painel rola por dentro e o campo de escrever fica sempre à vista,
  // como no Discord/WhatsApp Web. Sem conversa a mesma aba mostra os
  // convites, que são conteúdo comum e rolam com a página.
  const telaCheia =
    secao === "social" &&
    abaSocial === "amigos" &&
    chatAberto &&
    !amigoAberto &&
    !amigoPerfilAberto;

  // a seção vira classe no elemento raiz. `TabsSocial` só entra DENTRO do
  // social — ali ela é a navegação entre Amigos/Trilha, sem isso a Trilha
  // ficava inalcançável no celular. Já existiu também na estante, como
  // atalho para o social no PC (não havia BottomNav lá); o Masthead ganhou
  // seu próprio botão "Social" depois, e o atalho aqui virou duplicado.
  return (
    // ---------- `com-rail` ----------
    // O recuo que abre espaço para a coluna da esquerda mora nesta
    // classe, e não no `#app-view` solto, porque a estante pública e a
    // lista pública TAMBÉM são `#app-view` — e elas não têm rail. Sem a
    // classe, as duas ganhariam uma canaleta vazia de 200px no PC, que é
    // o mesmo defeito da tira preta que o `.masthead` solto causou na
    // tela de login.
    <div
      id="app-view"
      className={`secao-${secao} com-rail ${railRecolhido ? "rail-recolhido" : ""} ${telaCheia ? "tela-cheia" : ""} ${selecionando ? "selecionando" : ""}`}
    >
      {/* Primeiro filho do `#app-view`, e não do `<main>`: ele precisa ser
          a PRIMEIRA parada do Tab, antes do rail e do cabeçalho. Fica
          fora da tela até receber foco — ver `.pular-conteudo`. */}
      <a className="pular-conteudo" href="#conteudo" onClick={pularParaConteudo}>
        Pular para o conteúdo
      </a>
      <RailNav />
      <Masthead />
      {/* `tabIndex={-1}` para o `<main>` poder RECEBER foco sem entrar na
          ordem do Tab: ninguém tabula "para dentro" de um container. */}
      <main className="container" id="conteudo" tabIndex={-1} ref={conteudo}>
        {/* a barra de ferramentas é da estante: não faz sentido no social/perfil */}
        {secao === "lib" && !amigoAberto && !amigoPerfilAberto && <Toolbar />}
        {/* ---------- as abas da estante são DA ESTANTE ---------- */}
        {/* Elas apareciam no social também, como atalho de volta: clicar
            em "Lendo" lá dentro levava para a estante já filtrada. Saiu a
            pedido do dono, e a foto mostra por quê — no social a fileira
            ocupa uma linha inteira mostrando "TODOS 37 · LENDO 2 ·
            COMEÇAR 1", contagens da estante em cima de uma lista de
            amigos, e nenhuma delas marcada (a marca só acende em `lib`).
            Uma barra que não descreve o que está na tela e não indica
            onde se está.

            Nada fica inalcançável: voltar para a estante é o primeiro
            botão da `BottomNav` no celular e o do `RailNav` no PC. O que
            se perde é chegar lá JÁ filtrado por status, que é um atalho
            de um toque a menos.

            Vale para a estante do amigo também: `EstanteAmigo` mora na
            seção social, e a `aba` filtra a estante de QUEM ESTÁ VENDO —
            nunca a que está na tela. */}
        {secao === "lib" && <Tabs />}
        {secao === "social" && <TabsSocial />}

        {/* O ramo da estante não tem componente adiado, então o Suspense
            nunca segura nada nele — e a estante é a seção de entrada.
            O `fallback` só aparece ao abrir Social ou Perfil, uma vez
            cada. */}
        <Suspense fallback={<div className="loading mono">carregando…</div>}>
          {amigoAberto ? (
            <EstanteAmigo />
          ) : amigoPerfilAberto ? (
            <PerfilAmigo />
          ) : secao === "perfil" ? (
            <Perfil />
          ) : secao === "social" ? (
            <Social />
          ) : secao === "alta" ? (
            <EmAlta />
          ) : (
            <>
              <Tipbar />
              <MetaBar />
              <Tagbar />
              <Estante />
              <BarraSelecao />
            </>
          )}
        </Suspense>
      </main>
      <BottomNav />
      {telaLarga && paletaAberta && <PaletaComandos onClose={fecharPaleta} />}
    </div>
  );
}
