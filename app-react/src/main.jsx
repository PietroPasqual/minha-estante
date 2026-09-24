// ---------- a folha base entra ANTES de tudo ----------
// `import` é avaliado na ordem em que aparece, e o Rollup emite o CSS de
// um pedaço nessa mesma ordem. Com esta linha embaixo do `import App`,
// as folhas de feature que viajam no pedaço principal (a `estante.css`)
// eram escritas ANTES da folha base — e, em CSS de mesma
// especificidade, quem vem depois vence. Na prática o `index.css`
// passava a ganhar de uma regra de feature que deveria ganhar dele.
//
// As folhas adiadas (`social.css`, `perfil.css`) nunca tiveram esse
// problema: elas chegam ao `<head>` quando o pedaço carrega, sempre
// depois. Esta linha dá à folha ansiosa a mesma ordem.
import "./styles/index.css";

import React from "react";
import ReactDOM from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import AvisoConfig from "./components/AvisoConfig";
import { iniciarObservador } from "./services/observadorService";
import { ligarFecharSelectNoToque } from "./lib/select-toque";
import { iniciarInstalacaoPwa } from "./lib/instalacaoPwa";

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
iniciarInstalacaoPwa();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      {/* fora do App para aparecer em qualquer tela, inclusive nas que
          o App devolve antes da entrada (carregando, estante pública) */}
      <AvisoConfig />
      <App />
    </MotionConfig>
  </React.StrictMode>
);
