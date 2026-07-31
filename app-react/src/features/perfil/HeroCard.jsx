import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import * as avatarService from "../../services/avatarService";
import AvatarCropModal from "./AvatarCropModal";
import { IconLapis } from "../../components/Icons";

const fmtData = (iso) => iso
  ? new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso))
  : "—";

const fmtDataHora = (iso) => iso
  ? new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso))
  : "—";

// ---------- Cartão principal: avatar, nome, bio e atividade real ----------
export default function HeroCard({ amigosCount, obrasCount }) {
  const { user, perfil, setPerfil, mostrarToast } = useStore();
  const arquivoRef = useRef(null);
  const [enviando, setEnviando] = useState(false);
  const [bioAberta, setBioAberta] = useState(false);
  const [fotoParaCortar, setFotoParaCortar] = useState(null);

  const nome = user?.user_metadata?.display_name || perfil?.username || "Leitor";
  const bio = perfil?.bio || "";
  const bioCurta = bio.length > 90 && !bioAberta ? bio.slice(0, 90).trimEnd() + "…" : bio;

  const escolherArquivo = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { mostrarToast("Escolha um arquivo de imagem."); return; }
    setFotoParaCortar(URL.createObjectURL(file));
  };

  const fecharCorte = () => {
    if (fotoParaCortar) URL.revokeObjectURL(fotoParaCortar);
    setFotoParaCortar(null);
  };

  const salvarAvatarCortado = async (arquivoCortado) => {
    fecharCorte();
    if (!user) return;
    setEnviando(true);
    try {
      const url = await avatarService.enviarAvatar(arquivoCortado, user.id);
      setPerfil(await perfilService.salvarPerfil(user.id, { avatar_url: url }));
      mostrarToast("Foto de perfil atualizada!");
    } catch (err) {
      mostrarToast(err.message || "Não foi possível trocar a foto.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
    <section className="perfil-card">
      <span className="perfil-handle">Leitor</span>
      <div className="perfil-hero-top">
        <button
          type="button"
          className="perfil-avatar"
          onClick={() => arquivoRef.current?.click()}
          disabled={enviando}
          title="Trocar foto de perfil"
          aria-label="Trocar foto de perfil"
        >
          {perfil?.avatar_url
            ? <img src={perfil.avatar_url} alt="" />
            : <span aria-hidden="true">{nome.slice(0, 1).toUpperCase()}</span>}
          <span className="perfil-avatar-editar">{enviando ? "…" : <IconLapis />}</span>
        </button>
        <input ref={arquivoRef} type="file" accept="image/*" style={{ display: "none" }} onChange={escolherArquivo} />

        <div>
          <h2 className="perfil-hero-nome display">{nome}</h2>
          <span className="perfil-badge-membro">
            <span>Leitor</span>
            <span>desde {fmtData(user?.created_at)}</span>
          </span>
        </div>
      </div>

      {bio && (
        <p className="perfil-bio">
          {bioCurta}
          {bio.length > 90 && (
            <button type="button" onClick={() => setBioAberta(!bioAberta)}>
              {bioAberta ? "ler menos" : "ler mais"}
            </button>
          )}
        </p>
      )}

      <div className="perfil-activity mono">
        <div className="perfil-activity-item">
          <span className="perfil-activity-label">Entrou</span>
          <span className="perfil-activity-value">{fmtData(user?.created_at)}</span>
        </div>
        <div className="perfil-activity-item">
          <span className="perfil-activity-label">Última vez online</span>
          <span className="perfil-activity-value">{fmtDataHora(user?.last_sign_in_at)}</span>
        </div>
        <div className="perfil-activity-item">
          <span className="perfil-activity-label">Amigos</span>
          <span className="perfil-activity-value">{amigosCount}</span>
        </div>
        <div className="perfil-activity-item">
          <span className="perfil-activity-label">Obras na estante</span>
          <span className="perfil-activity-value">{obrasCount}</span>
        </div>
      </div>
    </section>
    {fotoParaCortar && (
      <AvatarCropModal src={fotoParaCortar} onCancel={fecharCorte} onSave={salvarAvatarCortado} />
    )}
    </>
  );
}
