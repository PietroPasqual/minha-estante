import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import Capa from "../../components/Capa";
import { IconChevronCima, IconChevronBaixo, IconPasta } from "../../components/Icons";
import { useStore } from "../../store/useStore";
import { obrasDaPasta } from "../../lib/pastas";
import "./organizar-pasta.css";

export default function OrganizarPastaModal({ nome, onClose }) {
  const obras = useStore((s) => s.obras);
  const colecoes = useStore((s) => s.colecoes);
  const salvar = useStore((s) => s.salvarOrganizacaoPasta);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const atual = colecoes?.find((c) => c.nome === nome);
  const [capas, setCapas] = useState(() => {
    const membros = new Set(obrasDaPasta(obras, nome).map((o) => o.id));
    return (atual?.capas_obras || []).filter((id) => membros.has(id));
  });
  const [ordem, setOrdem] = useState(atual?.ordem_obras || []);
  const [alterouCapa, setAlterouCapa] = useState(false);
  const [alterouOrdem, setAlterouOrdem] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const membros = useMemo(() => obrasDaPasta(obras, nome, false, ordem), [obras, nome, ordem]);
  const escolherCapa = (id) => {
    setCapas((atuais) =>
      atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id].slice(0, 3)
    );
    setAlterouCapa(true);
    setErro("");
  };
  const mover = (indice, direcao) => {
    const ids = membros.map((o) => o.id);
    const destino = indice + direcao;
    [ids[indice], ids[destino]] = [ids[destino], ids[indice]];
    // Arquivadas conservam sua ordem relativa, sem aparecer na lista.
    setOrdem([...ids, ...ordem.filter((id) => !ids.includes(id))]);
    setAlterouOrdem(true);
    setAviso(`${membros[indice].name}: posição ${destino + 1} de ${ids.length}.`);
  };
  const gravar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro("");
    const mudanca = {};
    if (alterouCapa) mudanca.capas_obras = capas;
    if (alterouOrdem) mudanca.ordem_obras = ordem;
    const resultado = await salvar(nome, mudanca);
    setSalvando(false);
    if (resultado.erro) {
      setErro(resultado.erro);
      return;
    }
    mostrarToast("Organização da pasta salva.");
    onClose();
  };
  return (
    <Modal
      rotulo="Organizar pasta"
      onClose={() => !salvando && onClose()}
      className="organizar-pasta-modal"
    >
      <h2 className="display">Organizar pasta</h2>
      <p className="organizar-pasta-nome">{nome}</p>
      <form onSubmit={gravar}>
        <fieldset disabled={salvando} className="organizar-pasta-campos">
          <legend className="sr-only">Capas e ordem das obras</legend>
          <div className="pasta-capas-titulo">
            <h3>Capas da pasta</h3>
            <span className="mono" aria-label={`${capas.length} de 3 capas escolhidas`}>
              {capas.length}/3
            </span>
          </div>
          <div
            className="pasta-escolher-capa"
            role="group"
            aria-label="Escolher até 3 obras para a pilha de capas"
          >
            <button
              type="button"
              className={`pasta-capa-opcao ${!capas.length ? "ativa" : ""}`}
              aria-pressed={!capas.length}
              onClick={() => {
                setCapas([]);
                setAlterouCapa(true);
              }}
            >
              <IconPasta />
              <span>Automático</span>
            </button>
            {membros.map((o) => (
              <button
                type="button"
                key={o.id}
                className={`pasta-capa-opcao ${capas.includes(o.id) ? "ativa" : ""}`}
                aria-pressed={capas.includes(o.id)}
                disabled={capas.length >= 3 && !capas.includes(o.id)}
                onClick={() => escolherCapa(o.id)}
                aria-label={`Destacar capa de ${o.name}`}
                title={o.name}
              >
                <Capa url={o.cover_url} nome={o.name} alt="" baseClass="pasta-capa-amostra" />
                {capas.includes(o.id) && (
                  <span className="pasta-capa-marcada" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="pasta-ordem-titulo">
            <h3>Ordem de leitura</h3>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setOrdem([]);
                setAlterouOrdem(true);
                setAviso("Ordem alfabética restaurada.");
              }}
            >
              Restaurar A–Z
            </button>
          </div>
          {membros.length ? (
            <ol className="pasta-ordem-lista">
              {membros.map((o, i) => (
                <li key={o.id}>
                  <span className="pasta-ordem-posicao mono" aria-hidden="true">
                    {i + 1}
                  </span>
                  <Capa url={o.cover_url} nome={o.name} alt="" baseClass="pasta-ordem-capa" />
                  <span className="pasta-ordem-nome">{o.name}</span>
                  <span className="pasta-ordem-acoes">
                    <button
                      type="button"
                      className="con-btn"
                      disabled={i === 0}
                      aria-label={`Subir ${o.name}`}
                      onClick={() => mover(i, -1)}
                    >
                      <IconChevronCima />
                    </button>
                    <button
                      type="button"
                      className="con-btn"
                      disabled={i === membros.length - 1}
                      aria-label={`Descer ${o.name}`}
                      onClick={() => mover(i, 1)}
                    >
                      <IconChevronBaixo />
                    </button>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sub">Adicione obras à pasta para organizar a ordem.</p>
          )}
        </fieldset>
        <p className="sr-only" role="status">
          {aviso}
        </p>
        {erro && (
          <p className="field-error" role="alert">
            {erro}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn-ghost" disabled={salvando} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={salvando || (!alterouCapa && !alterouOrdem)}
          >
            {salvando ? "Salvando…" : "Salvar organização"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
