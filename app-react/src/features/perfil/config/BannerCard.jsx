import { useRef, useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import * as avatarService from "../../../services/avatarService";
import { reduzirParaCorte } from "../../../lib/reduzirImagem";

// ---------- O banner do perfil, em Configurações › Aparência ----------
// A faixa que aparece no topo do mini-perfil e da retrospectiva. A
// coluna existia desde a Fase 2, mas não havia controle nenhum: quem
// procurava onde pôr ou tirar a faixa não achava.
//
// A ordem é a mesma da foto (useTrocarFoto): enviar, gravar no perfil e
// SÓ ENTÃO faxinar os antigos — se o perfil recusar, o arquivo novo sai
// e o banner anterior continua no ar.
export default function BannerCard() {
  const { user, perfil, setPerfil, mostrarToast } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast"
  );
  const arquivoRef = useRef(null);
  const [enviando, setEnviando] = useState(false);
  const banner = perfil?.banner_url || null;

  const gravar = async (url) => {
    setPerfil(await perfilService.salvarAparencia(user.id, { banner_url: url }));
  };

  // O balde e o CHECK do banco podem ainda não existir: quem não rodou o
  // storage-completo.sql vê o envio falhar, e a mensagem diz o que falta.
  const mensagemDeErro = (e) =>
    /banner|bucket|not found/i.test(String(e && e.message)) &&
    !/JPG|5 MB/.test(String(e && e.message))
      ? "O banner precisa da migração do banco (supabase/storage-completo.sql)."
      : e?.message || "Não foi possível trocar o banner.";

  const escolher = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || !user) return;
    setEnviando(true);
    try {
      // Reduzido como a foto: a do celular passa fácil dos 5 MB.
      const reduzido = await reduzirParaCorte(file);
      const envio = new File([reduzido], "banner", { type: reduzido.type || file.type });
      const { url, caminho } = await avatarService.enviarBanner(envio, user.id);
      try {
        await gravar(url);
      } catch (err) {
        // O perfil recusou: o arquivo novo sai, o banner anterior fica.
        await avatarService.descartarBanner(caminho);
        throw err;
      }
      avatarService.limparBannersAntigos(user.id, caminho);
      mostrarToast("Banner atualizado!");
    } catch (err) {
      mostrarToast(mensagemDeErro(err));
    } finally {
      setEnviando(false);
    }
  };

  const remover = async () => {
    if (!user) return;
    setEnviando(true);
    try {
      await gravar(null);
      avatarService.limparBannersAntigos(user.id, null);
      mostrarToast("Banner removido.");
    } catch (err) {
      mostrarToast(mensagemDeErro(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-banner">
        Banner do perfil
      </span>
      <p className="label-hint">
        Uma faixa de imagem no topo do seu cartão de perfil. Sem banner, a faixa fica na sua cor de
        destaque.
      </p>
      {banner && (
        <div
          className="banner-previa"
          style={{ backgroundImage: `url(${banner})` }}
          role="img"
          aria-label="Seu banner atual"
        />
      )}
      <div className="chips" role="group" aria-labelledby="g-banner">
        <button
          type="button"
          className="chip"
          disabled={enviando}
          onClick={() => arquivoRef.current?.click()}
        >
          {enviando ? "Enviando…" : banner ? "Trocar banner" : "Escolher banner"}
        </button>
        {banner && (
          <button type="button" className="chip" disabled={enviando} onClick={remover}>
            Remover banner
          </button>
        )}
      </div>
      <input
        ref={arquivoRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: "none" }}
        onChange={escolher}
      />
    </div>
  );
}
