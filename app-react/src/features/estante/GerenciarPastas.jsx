import { useMemo, useState } from "react";
import Modal from "../../components/Modal";
import { IconPasta } from "../../components/Icons";
import {
  descendentesDaPasta,
  obrasDaArvore,
  opcoesDePasta,
} from "../../lib/hierarquiaPastas";
import { useStore } from "../../store/useStore";
import "./estante.css";

export default function GerenciarPastas() {
  const pastas = useStore((s) => s.pastasHierarquicas);
  const obras = useStore((s) => s.obras);
  const pastaAtualId = useStore((s) => s.pastaAtualId);
  const fechar = useStore((s) => s.fecharGerenciadorPastas);
  const abrir = useStore((s) => s.abrirPastaHierarquica);
  const criar = useStore((s) => s.criarPastaHierarquica);
  const renomear = useStore((s) => s.renomearPastaHierarquica);
  const mover = useStore((s) => s.moverPastaHierarquica);
  const excluir = useStore((s) => s.excluirPastaHierarquica);
  const [nome, setNome] = useState("");
  const [parentId, setParentId] = useState(pastaAtualId || "");
  const [editando, setEditando] = useState(null);
  const [movendo, setMovendo] = useState(null);
  const [destino, setDestino] = useState("");
  const [excluindo, setExcluindo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const opcoes = useMemo(() => opcoesDePasta(pastas), [pastas]);

  const salvarNome = async (evento) => {
    evento.preventDefault();
    setOcupado(true);
    const ok = editando
      ? await renomear(editando.id, nome)
      : await criar(nome, parentId || null);
    setOcupado(false);
    if (ok) {
      setNome("");
      setEditando(null);
    }
  };

  const iniciarEdicao = (pasta) => {
    setEditando(pasta);
    setNome(pasta.nome);
    setParentId(pasta.parent_id || "");
  };

  const confirmarMovimento = async () => {
    if (!movendo) return;
    setOcupado(true);
    const ok = await mover(movendo.id, destino || null);
    setOcupado(false);
    if (ok) setMovendo(null);
  };

  const confirmarExclusao = async (modo) => {
    if (!excluindo) return;
    setOcupado(true);
    const ok = await excluir(excluindo.id, modo);
    setOcupado(false);
    if (ok) setExcluindo(null);
  };

  const alvosInvalidos = movendo
    ? new Set([movendo.id, ...descendentesDaPasta(pastas, movendo.id)])
    : new Set();
  const afetadas = excluindo ? obrasDaArvore(obras, pastas, excluindo.id).length : 0;
  const subpastas = excluindo ? descendentesDaPasta(pastas, excluindo.id).size : 0;

  return (
    <Modal onClose={fechar} className="gerenciar-pastas" rotulo="Gerenciar pastas">
      <h2>Pastas</h2>
      <p className="modal-sub">Organize sua estante sem alterar as obras ou listas públicas existentes.</p>

      <form className="pasta-editor" onSubmit={salvarNome}>
        <label htmlFor="pasta-nome">{editando ? "Novo nome" : "Nova pasta"}</label>
        <div className="pasta-editor-linha">
          <input
            id="pasta-nome"
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            maxLength={80}
            autoFocus
            placeholder="Nome da pasta"
          />
          <button type="submit" className="btn-primary" disabled={ocupado || !nome.trim()}>
            {editando ? "Renomear" : "Criar"}
          </button>
        </div>
        {!editando && (
          <label className="pasta-destino">
            Dentro de
            <select value={parentId} onChange={(evento) => setParentId(evento.target.value)}>
              <option value="">Biblioteca (raiz)</option>
              {opcoes.map((pasta) => (
                <option value={pasta.id} key={pasta.id}>{pasta.rotulo}</option>
              ))}
            </select>
          </label>
        )}
        {editando && (
          <button type="button" className="btn-ghost" onClick={() => { setEditando(null); setNome(""); }}>
            Cancelar edição
          </button>
        )}
      </form>

      <div className="pastas-arvore" role="list" aria-label="Pastas da estante">
        {!opcoes.length && <p className="pasta-vazia">Nenhuma pasta criada.</p>}
        {opcoes.map((pasta) => (
          <div className="pasta-linha" role="listitem" style={{ "--nivel": pasta.nivel }} key={pasta.id}>
            <button type="button" className="pasta-linha-nome" onClick={() => { abrir(pasta.id); fechar(); }}>
              <IconPasta /> <span>{pasta.nome}</span>
            </button>
            <span className="pasta-linha-acoes">
              <button type="button" onClick={() => iniciarEdicao(pasta)}>Renomear</button>
              <button type="button" onClick={() => { setMovendo(pasta); setDestino(pasta.parent_id || ""); }}>Mover</button>
              <button type="button" className="pasta-acao-perigo" onClick={() => setExcluindo(pasta)}>Excluir</button>
            </span>
          </div>
        ))}
      </div>

      {movendo && (
        <section className="pasta-confirmacao" aria-label={`Mover ${movendo.nome}`}>
          <strong>Mover “{movendo.nome}”</strong>
          <select value={destino} onChange={(evento) => setDestino(evento.target.value)}>
            <option value="">Biblioteca (raiz)</option>
            {opcoes.filter((pasta) => !alvosInvalidos.has(pasta.id)).map((pasta) => (
              <option value={pasta.id} key={pasta.id}>{pasta.rotulo}</option>
            ))}
          </select>
          <div>
            <button type="button" className="btn-ghost" onClick={() => setMovendo(null)}>Cancelar</button>
            <button type="button" className="btn-primary" disabled={ocupado} onClick={confirmarMovimento}>Mover</button>
          </div>
        </section>
      )}

      {excluindo && (
        <section className="pasta-confirmacao pasta-confirmacao-exclusao" aria-label={`Excluir ${excluindo.nome}`}>
          <strong>Excluir “{excluindo.nome}”?</strong>
          <p>{afetadas} {afetadas === 1 ? "obra será afetada" : "obras serão afetadas"} e {subpastas} {subpastas === 1 ? "subpasta" : "subpastas"}. Nenhuma obra será excluída.</p>
          <div className="pasta-excluir-acoes">
            <button type="button" className="btn-ghost" onClick={() => setExcluindo(null)}>Cancelar</button>
            <button type="button" className="btn-ghost" disabled={ocupado} onClick={() => confirmarExclusao("pai")}>Mover conteúdo para a pasta anterior</button>
            <button type="button" className="btn-primary danger" disabled={ocupado} onClick={() => confirmarExclusao("sem_pasta")}>Deixar obras sem pasta</button>
          </div>
        </section>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fechar}>Concluir</button>
      </div>
    </Modal>
  );
}
