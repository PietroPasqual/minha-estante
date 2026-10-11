import { useEffect, useState } from "react";
import Modal from "../../components/Modal";
import { useStore } from "../../store/useStore";
import { nomesDasPastas } from "../../lib/pastas";

export default function MoverParaPastaModal({ ids, onClose }) {
  const obras = useStore((s) => s.obras);
  const colecoes = useStore((s) => s.colecoes);
  const carregar = useStore((s) => s.carregarPastas);
  const mover = useStore((s) => s.moverParaPasta);
  const [destino, setDestino] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => {
    carregar();
  }, [carregar]);
  const alvos = obras.filter((o) => ids.includes(o.id) && (o.serie || "") !== destino);
  const enviar = async (e) => {
    e.preventDefault();
    if (salvando || !alvos.length) return;
    setSalvando(true);
    setErro("");
    const resultado = await mover(ids, destino || null);
    setSalvando(false);
    if (resultado.erro) {
      setErro(resultado.erro);
      return;
    }
    onClose();
  };
  return (
    <Modal rotulo="Mover para pasta" onClose={() => !salvando && onClose()}>
      <h2 className="display">Mover para pasta</h2>
      <form onSubmit={enviar}>
        <div className="field">
          <label htmlFor="pasta-destino">Destino</label>
          <select
            id="pasta-destino"
            value={destino}
            disabled={salvando}
            onChange={(e) => {
              setDestino(e.target.value);
              setErro("");
            }}
          >
            <option value="">Sem pasta</option>
            {nomesDasPastas(obras, colecoes).map((nome) => (
              <option key={nome} value={nome}>
                {nome}
              </option>
            ))}
          </select>
        </div>
        {erro && (
          <p className="field-error" role="alert">
            {erro}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn-ghost" disabled={salvando} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={salvando || !alvos.length}>
            {salvando
              ? "Movendo…"
              : `Mover ${alvos.length} ${alvos.length === 1 ? "obra" : "obras"}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
