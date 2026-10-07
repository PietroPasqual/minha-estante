import { useEffect, useRef, useState } from "react";
import Modal from "../../components/Modal";
import { GUIA } from "../../lib/guia";
import DadosPublicos from "./DadosPublicos";
import PrimeirosPassos from "./PrimeirosPassos";
import "./publico.css";

const quemPodeVer = {
  titulo: "Quem pode ver minha estante?",
  resposta: GUIA.find((item) => item.nome === "Quem vê sua estante").desc,
  extra:
    "Se você ativar a estante pública ou compartilhar uma lista por link, quem receber esse link poderá ver o conteúdo sem entrar. O link da estante pública pode ser desativado ou renovado em Perfil › Configurações › Privacidade.",
};
export default function AjudaPublica({ aoFechar, secaoInicial = "ajuda" }) {
  const [secao, setSecao] = useState(secaoInicial);
  const titulo = useRef(null);
  // O título anuncia a seção escolhida e põe seu começo na tela. O
  // Modal continua prendendo o Tab; o botão que abriu a ajuda fica
  // guardado na PortaDeEntrada para receber o foco ao fechar.
  useEffect(() => {
    titulo.current?.focus();
    titulo.current?.scrollIntoView?.({ block: "nearest" });
  }, [secao]);
  const conteudo = useRef(null);
  useEffect(() => {
    if (conteudo.current) conteudo.current.scrollTop = 0;
  }, [secao]);
  const dados = secao === "dados";
  return (
    <Modal rotulo="Ajuda do Estanty" className="ajuda-publica" onClose={aoFechar}>
      <header className="ajuda-publica-cabecalho">
        <div className="ajuda-publica-topo">
          <h2 className="display" tabIndex={-1} ref={titulo}>
            {dados ? "Seus dados no Estanty" : "Ajuda"}
          </h2>
          <button
            type="button"
            className="btn-ghost ajuda-publica-fechar"
            onClick={aoFechar}
            aria-label="Fechar ajuda"
            title="Fechar ajuda"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="ajuda-publica-abas" role="group" aria-label="Assuntos da ajuda">
          {[
            ["ajuda", "Primeiros passos"],
            ["dados", "Seus dados"],
          ].map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
              className="btn-ghost"
              aria-pressed={secao === id}
              onClick={() => setSecao(id)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </header>
      <div className="ajuda-publica-conteudo" ref={conteudo}>
        {dados ? (
          <DadosPublicos visibilidade={quemPodeVer} />
        ) : (
          <PrimeirosPassos visibilidade={quemPodeVer} aoVerDados={() => setSecao("dados")} />
        )}
      </div>
    </Modal>
  );
}
