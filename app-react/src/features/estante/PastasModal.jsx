import { useEffect, useMemo, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import { nomesDasPastas } from "../../lib/pastas";
import { IconPasta, IconChevronDir } from "../../components/Icons";
import Modal from "../../components/Modal";
import ExcluirPasta from "./ExcluirPasta";
import "./estante.css";
import "./pastas.css";

export default function PastasModal() {
  const {
    obras,
    colecoes,
    carregarPastas,
    criarPasta,
    renomearPasta,
    fecharPastas,
    abrirPasta,
    setSecao,
    mostrarToast,
  } = useCampos(
    "obras",
    "colecoes",
    "carregarPastas",
    "criarPasta",
    "renomearPasta",
    "fecharPastas",
    "abrirPasta",
    "setSecao",
    "mostrarToast"
  );
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  // A pasta em edição de nome, e o erro DELA (o de cima é do "criar").
  const [renomeando, setRenomeando] = useState(null);
  const [erroNome, setErroNome] = useState("");

  const renomear = async (antigo, novo) => {
    const r = await renomearPasta(antigo, novo);
    if (r.erro) {
      setErroNome(r.erro);
      return;
    }
    setRenomeando(null);
    setErroNome("");
    if (novo.trim() !== antigo) mostrarToast(`Pasta renomeada para "${novo.trim()}".`);
  };
  const lista = useRef(null);
  const campoNome = useRef(null);
  const pastas = useMemo(() => nomesDasPastas(obras, colecoes), [obras, colecoes]);
  const quantidades = useMemo(() => {
    const contagem = new Map();
    obras.forEach((obra) => {
      if (obra.serie) contagem.set(obra.serie, (contagem.get(obra.serie) || 0) + 1);
    });
    return contagem;
  }, [obras]);

  useEffect(() => {
    carregarPastas();
  }, [carregarPastas]);

  // Excluir tira da janela a linha que tinha o foco. Ele passa para a
  // linha que ficou no lugar dela (ou a de cima, se era a última) e, sem
  // pasta nenhuma, para o campo do nome — sem roubar o foco de quem já
  // foi para outro lugar enquanto a exclusão corria.
  const focarDepoisDeExcluir = (indice) =>
    setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const linhas = lista.current?.querySelectorAll(".pastas-abrir") || [];
      (linhas[Math.min(indice, linhas.length - 1)] || campoNome.current)?.focus();
    }, 0);

  const criar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErro("");
    setSalvando(true);
    const minha = guardaDeConta(useStore.getState);
    const resultado = await criarPasta(nome);
    if (!minha()) return;
    setSalvando(false);
    if (resultado.erro) {
      setErro(resultado.erro);
      return;
    }
    setNome("");
    mostrarToast("Pasta criada.");
  };

  return (
    <Modal rotulo="Pastas" onClose={fecharPastas} className="pastas-modal">
      <h2 className="display">Pastas</h2>
      <form onSubmit={criar} className="pastas-criar">
        <div className="field">
          <label htmlFor="pasta-nome">Nome da nova pasta</label>
          <input
            ref={campoNome}
            id="pasta-nome"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setErro("");
            }}
            disabled={salvando}
            aria-invalid={!!erro}
            aria-describedby={erro ? "pasta-erro" : undefined}
          />
        </div>
        {erro && (
          <p id="pasta-erro" className="field-error" role="alert">
            {erro}
          </p>
        )}
        <button className="btn-primary" type="submit" disabled={salvando}>
          {salvando ? "Criando…" : "Criar pasta"}
        </button>
      </form>
      {pastas.length > 0 && (
        <ul className="pastas-lista" aria-label="Suas pastas" ref={lista}>
          {pastas.map((pasta, indice) => {
            const quantidade = quantidades.get(pasta) || 0;
            return (
              <li key={pasta}>
                {renomeando === pasta ? (
                  <form
                    className="pastas-renomear"
                    onSubmit={(e) => {
                      e.preventDefault();
                      renomear(pasta, e.currentTarget.elements.nome.value);
                    }}
                  >
                    <input
                      name="nome"
                      defaultValue={pasta}
                      autoFocus
                      onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => {
                        if (e.key !== "Escape") return;
                        e.preventDefault();
                        e.stopPropagation();
                        setRenomeando(null);
                        setErroNome("");
                      }}
                      aria-label={`Novo nome da pasta ${pasta}`}
                      aria-invalid={!!erroNome}
                    />
                    <button type="submit" className="btn-fetch">
                      Salvar
                    </button>
                    {erroNome && (
                      <p className="field-error" role="alert">
                        {erroNome}
                      </p>
                    )}
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className="pastas-abrir"
                      onClick={() => {
                        fecharPastas();
                        setSecao("lib");
                        abrirPasta(pasta);
                      }}
                    >
                      <IconPasta /> <span className="pastas-nome">{pasta}</span>
                      <span className="mono">
                        {quantidade} {quantidade === 1 ? "obra" : "obras"}
                      </span>
                      <IconChevronDir />
                    </button>
                    <button
                      type="button"
                      className="pastas-lapis"
                      onClick={() => {
                        setRenomeando(pasta);
                        setErroNome("");
                      }}
                      aria-label={`Renomear a pasta ${pasta}`}
                      title="Renomear"
                    >
                      ✎
                    </button>
                    <ExcluirPasta
                      nome={pasta}
                      compacto
                      aoExcluir={() => focarDepoisDeExcluir(indice)}
                    />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fecharPastas}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
