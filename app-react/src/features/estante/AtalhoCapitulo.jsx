import { useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { candidatasDoAtalho, semAtalho } from "../../lib/atalhoCapitulo";
import { fmtChap } from "../../lib/helpers";
import { capTravado } from "../../lib/releitura";

// ---------- "marcar o capítulo" vindo de fora ----------
// Abre quando o endereço chega com `?atualizar=`: o botão da extensão do
// navegador, ou o link de uma obra no "Onde parei no mangá?". O atalho
// NUNCA grava sozinho: o título de uma aba é um palpite, e quem confirma
// a obra e o número é a pessoa. Fechar sem confirmar não muda nada.
export default function AtalhoCapitulo({ atalho, onFechar }) {
  const obras = useStore((s) => s.obras);
  const definirCap = useStore((s) => s.definirCap);
  const abrirForm = useStore((s) => s.abrirForm);
  const mostrarToast = useStore((s) => s.mostrarToast);

  const candidatas = useMemo(
    () => candidatasDoAtalho(obras, atalho.titulo),
    [obras, atalho.titulo]
  );
  const [escolhida, setEscolhida] = useState(() => candidatas[0]?.id ?? null);
  const [valor, setValor] = useState(atalho.cap === null ? "" : String(atalho.cap));
  const [gravando, setGravando] = useState(false);

  // Sai do endereço ao fechar, por qualquer caminho: recarregar a página
  // depois não pode reabrir a pergunta.
  const fechar = () => {
    history.replaceState(history.state, "", location.pathname + semAtalho(location.search));
    onFechar();
  };

  const obra = candidatas.find((o) => o.id === escolhida) ?? null;
  const numero = valor.trim() === "" ? null : Number(valor.replace(",", "."));
  const valido = numero !== null && Number.isFinite(numero) && numero >= 0;
  const atual = obra ? Number(obra.chapter) || 0 : 0;
  // Finalizada não mexe no capítulo (a mesma trava do + e do campo do
  // card): oferecer o botão seria prometer uma gravação que não acontece.
  const travada = capTravado(obra);

  const confirmar = async () => {
    if (!obra || !valido || travada || gravando) return;
    setGravando(true);
    await definirCap(obra.id, numero);
    mostrarToast(`${obra.name}: cap. ${fmtChap(numero)} marcado.`);
    fechar();
  };

  const adicionar = () => {
    fechar();
    abrirForm({ name: atalho.titulo });
  };

  if (!candidatas.length) {
    return (
      <Modal onClose={fechar} rotulo="Marcar capítulo">
        <h2 className="display">Não achei na sua estante</h2>
        <p className="sub">
          Nenhuma obra da estante parece ser <strong>{atalho.titulo}</strong>.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={fechar}>
            Fechar
          </button>
          <button type="button" className="btn-fetch" onClick={adicionar}>
            Adicionar à estante
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={fechar} rotulo="Marcar capítulo">
      <h2 className="display">Marcar capítulo</h2>
      <p className="sub">
        Da página: <strong>{atalho.titulo}</strong>
      </p>

      {candidatas.length > 1 ? (
        <fieldset className="field atalho-obras">
          <legend>Qual obra?</legend>
          {candidatas.map((o) => (
            <label key={o.id} className="atalho-obra">
              <input
                type="radio"
                name="atalho-obra"
                value={o.id}
                checked={escolhida === o.id}
                onChange={() => setEscolhida(o.id)}
              />
              <span>{o.name}</span>
              <span className="mono atalho-atual">cap. {fmtChap(Number(o.chapter) || 0)}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p>
          <strong>{obra.name}</strong> <span className="mono">— hoje no cap. {fmtChap(atual)}</span>
        </p>
      )}

      <div className="field">
        <label htmlFor="atalho-cap">Capítulo</label>
        <input
          id="atalho-cap"
          type="text"
          inputMode="decimal"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="Ex.: 187"
          autoFocus
        />
        {travada ? (
          <p className="sub">
            Esta obra está finalizada. Para marcar outro capítulo, comece uma releitura pelo card.
          </p>
        ) : valido && obra && numero <= atual ? (
          <p className="sub">Você já está no cap. {fmtChap(atual)} desta obra.</p>
        ) : null}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fechar}>
          Agora não
        </button>
        <button
          type="button"
          className="btn-fetch"
          onClick={() => void confirmar()}
          disabled={!valido || !obra || travada || gravando}
        >
          {valido ? `Marcar cap. ${fmtChap(numero)}` : "Marcar"}
        </button>
      </div>
    </Modal>
  );
}
