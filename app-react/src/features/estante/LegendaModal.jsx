import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { enviarImagemDoPost } from "../../services/postsService";

const LIMITE = 280;

// ---------- Legenda e foto opcionais do post ----------
// Abre quando alguém toca em "Adicionar legenda" no toast que aparece ao
// marcar uma obra como lendo ou finalizada pelo <select> do card (ver
// `publicarComLegenda` no estanteSlice). É a ÚNICA chance de comentar
// esse post: não existe como editá-lo depois — não há policy de UPDATE
// em atividades.sql, de propósito.
//
// A foto sobe NA HORA que é escolhida, e não junto do "Publicar" — o
// mesmo desenho do envio de capa em ObraForm.jsx. Assim uma falha de
// envio nunca trava a publicação: o texto e o "Publicar sem legenda"
// continuam funcionando enquanto a pessoa tenta de novo, ou desiste da
// foto e segue sem ela.
//
// Por isso toda saída SEM foto pendente publica, inclusive fechar sem
// escrever nada (ESC, clique fora, arrastar para baixo): o post já ia
// sair sem legenda antes deste recurso existir, e fechar o modal não
// pode fazê-lo sumir.
export default function LegendaModal() {
  const legendaAberto = useStore((s) => s.legendaAberto);
  const fecharLegenda = useStore((s) => s.fecharLegenda);
  const user = useStore((s) => s.user);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState("");
  const [imagemUrl, setImagemUrl] = useState(null);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const arquivoRef = useRef(null);

  if (!legendaAberto) return null;
  const { frase, onPublicar } = legendaAberto;

  const escolherFoto = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || !user) return;
    setEnviandoFoto(true);
    try {
      setImagemUrl(await enviarImagemDoPost(file, user.id));
    } catch (err) {
      mostrarToast(err.message || "Não foi possível enviar a imagem.");
    } finally {
      setEnviandoFoto(false);
    }
  };

  const publicar = (comTexto) => {
    onPublicar(comTexto ? texto.trim() || null : null, imagemUrl);
    fecharLegenda();
  };

  return (
    <Modal onClose={() => publicar(false)} rotulo="Adicionar legenda ao post">
      <h2 className="display">{frase}</h2>
      <p className="sub">Quer contar mais alguma coisa nesse post?</p>

      <div className="field">
        <label htmlFor="legenda-texto">Legenda (opcional)</label>
        <textarea
          id="legenda-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: finalmente terminei essa!"
          maxLength={LIMITE}
          rows={3}
          autoFocus
        />
      </div>

      {imagemUrl ? (
        <div className="legenda-foto-preview">
          <img src={imagemUrl} alt="" />
          <button type="button" className="btn-ghost" onClick={() => setImagemUrl(null)}>
            Remover foto
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn-ghost legenda-foto-btn"
          onClick={() => arquivoRef.current?.click()}
          disabled={enviandoFoto}
        >
          {enviandoFoto ? "Enviando…" : "+ Adicionar foto"}
        </button>
      )}
      <input
        ref={arquivoRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={escolherFoto}
      />

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={() => publicar(false)}>
          Publicar sem legenda
        </button>
        <button type="button" className="btn-fetch" onClick={() => publicar(true)}>
          Publicar
        </button>
      </div>
    </Modal>
  );
}
