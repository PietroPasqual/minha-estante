import { useEffect, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import { IconPasta } from "../../components/Icons";
import "./campo-pasta.css";

// ---------- o campo Pasta do formulário da obra ----------
// Escolher continua sendo um `<select>` com as pastas que existem: digitar
// o nome no próprio campo criava pasta por engano a cada erro de
// digitação, e foi isso que separou a criação do cadastro.
//
// O que faltava era o caminho. Criar uma pasta exigia fechar o
// formulário, achar "Pastas" no menu da estante e voltar. O "+ Nova
// pasta" abre a criação aqui mesmo — o mesmo `criarPasta` da tela de
// Pastas, com as mesmas regras — e a pasta criada já fica escolhida.
export default function CampoPasta({ pasta, setPasta, pastas }) {
  const { criarPasta, mostrarToast } = useCampos("criarPasta", "mostrarToast");
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const botaoNova = useRef(null);
  const campoNome = useRef(null);
  const escolha = useRef(null);
  // Para onde o foco volta quando a criação fecha: o `+ Nova pasta` ao
  // cancelar, o `<select>` com a pasta nova ao criar.
  const focoAoFechar = useRef(null);

  useEffect(() => {
    if (criando) campoNome.current?.focus();
    else if (focoAoFechar.current) {
      focoAoFechar.current.focus();
      focoAoFechar.current = null;
    }
  }, [criando]);

  const fechar = (destino) => {
    focoAoFechar.current = destino;
    setCriando(false);
    setNome("");
    setErro("");
  };

  const criar = async () => {
    if (salvando) return;
    const limpo = nome.trim();
    if (!limpo) {
      setErro("Dê um nome para a pasta.");
      return;
    }
    // Já existe: escolher é o que a pessoa queria, e não um erro.
    if (pastas.includes(limpo)) {
      setPasta(limpo);
      fechar(escolha.current);
      return;
    }
    setErro("");
    setSalvando(true);
    const minha = guardaDeConta(useStore.getState);
    const resultado = await criarPasta(limpo);
    if (!minha()) return;
    setSalvando(false);
    if (resultado.erro) {
      setErro(resultado.erro);
      return;
    }
    setPasta(resultado.nome);
    fechar(escolha.current);
    mostrarToast("Pasta criada.");
  };

  return (
    <div className="field campo-largo campo-pasta">
      <label htmlFor="f-serie">Pasta</label>
      <div className="campo-pasta-linha">
        <select id="f-serie" ref={escolha} value={pasta} onChange={(e) => setPasta(e.target.value)}>
          <option value="">Sem pasta</option>
          {pasta && !pastas.includes(pasta) && (
            <option value={pasta} disabled>
              {pasta} (pasta indisponível)
            </option>
          )}
          {pastas.map((nomePasta) => (
            <option value={nomePasta} key={nomePasta}>
              {nomePasta}
            </option>
          ))}
        </select>
        {/* Sempre montado: é para ele que o foco volta ao cancelar. */}
        <button
          type="button"
          className="btn-fetch"
          ref={botaoNova}
          onClick={() => (criando ? fechar(botaoNova.current) : setCriando(true))}
          aria-expanded={criando}
          aria-controls={criando ? "f-pasta-nova-caixa" : undefined}
          disabled={salvando}
        >
          <IconPasta aria-hidden="true" /> Nova pasta
        </button>
      </div>

      {criando && (
        <div className="campo-pasta-nova" id="f-pasta-nova-caixa">
          <label htmlFor="f-pasta-nova">Nome da nova pasta</label>
          <div className="campo-pasta-linha">
            <input
              id="f-pasta-nova"
              ref={campoNome}
              value={nome}
              maxLength={120}
              autoComplete="off"
              disabled={salvando}
              aria-invalid={!!erro}
              aria-describedby={erro ? "f-pasta-nova-erro" : undefined}
              onChange={(e) => {
                setNome(e.target.value);
                setErro("");
              }}
              // Enter cria a pasta e Escape fecha só esta caixinha: sem
              // parar a propagação, o Escape fecharia o formulário inteiro.
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  criar();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  fechar(botaoNova.current);
                }
              }}
            />
            <button
              type="button"
              className="btn-fetch campo-pasta-criar"
              onClick={criar}
              disabled={salvando}
            >
              {salvando ? "Criando…" : "Criar"}
            </button>
            <button
              type="button"
              className="btn-fetch"
              onClick={() => fechar(botaoNova.current)}
              disabled={salvando}
            >
              Cancelar
            </button>
          </div>
          {erro && (
            <p id="f-pasta-nova-erro" className="field-error" role="alert">
              {erro}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
