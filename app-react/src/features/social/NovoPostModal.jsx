import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import { enviarImagemDoPost } from "../../services/postsService";

const LIMITE = 280;

// ---------- Compositor de um post livre ----------
// O botão "Publicar" do feed — ao contrário de todo outro post do app,
// este não nasce de mudar o status de uma obra. É a diferença entre
// `criarPost` (socialSlice) e `publicarComLegenda`/`salvarResenha`
// (estanteSlice): não há "evento que já aconteceu" esperando um
// complemento, então fechar sem publicar aqui NÃO publica nada — o
// oposto do LegendaModal, que já tem um post garantido por trás.
//
// Mesmo desenho de foto do LegendaModal e do ComentariosModal: sobe na
// hora que é escolhida, não junto do "Publicar", para uma falha de
// envio nunca travar o texto.
export default function NovoPostModal() {
  const novoPostAberto = useStore((s) => s.novoPostAberto);
  const fecharNovoPost = useStore((s) => s.fecharNovoPost);
  const criarPost = useStore((s) => s.criarPost);
  const user = useStore((s) => s.user);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [texto, setTexto] = useState("");
  const [imagemUrl, setImagemUrl] = useState(null);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const arquivoRef = useRef(null);

  if (!novoPostAberto) return null;

  const fechar = () => {
    setTexto("");
    setImagemUrl(null);
    fecharNovoPost();
  };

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

  const podePublicar = texto.trim().length > 0 || !!imagemUrl;

  const publicar = () => {
    if (!podePublicar) return;
    criarPost(texto, imagemUrl);
    fechar();
  };

  return (
    <Modal onClose={fechar} rotulo="Publicar no feed">
      <h2 className="display">Publicar</h2>

      <div className="field">
        <label htmlFor="post-texto">O que você quer contar?</label>
        <textarea
          id="post-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Fale sobre uma leitura, uma resenha, ou qualquer coisa…"
          maxLength={LIMITE}
          rows={4}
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
        <button type="button" className="btn-ghost" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" className="btn-fetch" disabled={!podePublicar} onClick={publicar}>
          Publicar
        </button>
      </div>
    </Modal>
  );
}
