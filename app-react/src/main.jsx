import React from "react";
import ReactDOM from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import AvisoConfig from "./components/AvisoConfig";
import "./styles/index.css";

// Ponto de entrada: monta o App dentro do <div id="root"> do index.html.
// O MotionConfig com reducedMotion="user" faz o Motion respeitar quem
// pediu menos animação no sistema (acessibilidade).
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
