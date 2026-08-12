import React from "react";
import ReactDOM from "react-dom/client";
import { LazyMotion, MotionConfig } from "motion/react";
import App from "./App";
import AvisoConfig from "./components/AvisoConfig";
import { iniciarObservador } from "./lib/observador";
import { ligarFecharSelectNoToque } from "./lib/select-toque";
import "./styles/index.css";

// ---------- as animações vêm DEPOIS da primeira pintura ----------
// A Motion inteira pesava 32 kB gzip e entrava no caminho crítico, com
// `modulepreload`: ninguém via nada antes de ela baixar. Com o
// `LazyMotion`, só o núcleo dela entra (~5 kB) e as features pesadas
// (`domMax`, ~28 kB) são buscadas por este `import()` assim que o app
// monta — o conteúdo aparece antes, e a animação entra quando chega.
//
// ---------- por que a segunda tentativa ----------
// Enquanto as features não chegam, todo `m.algo` fica parado no
// `initial` — e o `initial` do modal e dos cards da estante é
// `opacity: 0`. Ou seja: se este pedaço NUNCA carregar, o conteúdo fica
// invisível, sem erro na tela. Uma falha de rede passageira é a causa
// realista, e uma segunda tentativa cobre justamente essa.
const carregarAnimacoes = () => import("./lib/animacoes").catch(() => import("./lib/animacoes"));

// Ponto de entrada: monta o App dentro do <div id="root"> do index.html.
// O MotionConfig com reducedMotion="user" faz o Motion respeitar quem
// pediu menos animação no sistema (acessibilidade).
// Captura automática de erro não tratado e de promessa rejeitada.
// Fora do caminho de render de propósito: se o rastreador falhar, a
// tela não espera nem quebra por causa dele.
iniciarObservador();

// Um ouvinte só, para os cinco `<select>` do app: no celular, tocar de
// novo no controle aberto tem de fechar a lista. Ver lib/select-toque.js.
ligarFecharSelectNoToque();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <LazyMotion features={carregarAnimacoes} strict>
      <MotionConfig reducedMotion="user">
        {/* fora do App para aparecer em qualquer tela, inclusive nas que
          o App devolve antes da entrada (carregando, estante pública) */}
        <AvisoConfig />
        <App />
      </MotionConfig>
    </LazyMotion>
  </React.StrictMode>
);
