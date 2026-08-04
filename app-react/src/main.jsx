import React from "react";
import ReactDOM from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import AvisoConfig from "./components/AvisoConfig";
import { iniciarObservador } from "./lib/observador";
import "./styles/index.css";

// Ponto de entrada: monta o App dentro do <div id="root"> do index.html.
// O MotionConfig com reducedMotion="user" faz o Motion respeitar quem
// pediu menos animação no sistema (acessibilidade).
// Captura automática de erro não tratado e de promessa rejeitada.
// Fora do caminho de render de propósito: se o rastreador falhar, a
// tela não espera nem quebra por causa dele.
iniciarObservador();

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
