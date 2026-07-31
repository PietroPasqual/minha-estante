import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { limparNick, fmtChap, tempoRel } from "../../lib/helpers";
import { IconLivroFechado, IconPerfil, IconChatBalao } from "../../components/Icons";

// ---------- Aba Amigos ----------
export default function Amigos() {
  const { user, amizades, nomes, carregarSocial, mostrarToast, abrirEstanteAmigo, abrirPerfilAmigo, abrirChat, naoLidas, atividade, visitas } = useStore();
  const [nick, setNick] = useState("");
  const [convidando, setConvidando] = useState(false);

  useEffect(() => { carregarSocial(); }, [carregarSocial]);

  const meuId = user?.id;
  const aceitos = amizades.filter((a) => a.status === "aceita");
  const recebidos = amizades.filter((a) => a.status === "pendente" && a.para === meuId);
  const enviados = amizades.filter((a) => a.status === "pendente" && a.de === meuId);
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";

  const textoAtividade = (uid) => {
    const u = atividade[uid];
    if (!u) return "sem atividade recente";
    const verbo = u.status === "finalizado" ? "🏁 finalizou" : "lendo";
    return `${verbo} ${u.name} · cap. ${fmtChap(u.chapter)} · ${tempoRel(u.updated_at)}`;
  };

  const convidar = async () => {
    const limpo = limparNick(nick);
    if (limpo.length < 3) { mostrarToast("Digite o @nick da pessoa (3+ caracteres)."); return; }
    setConvidando(true);
    try {
      const achado = await social.convidarPorNick(limpo);
      mostrarToast(`Convite enviado para ${achado.display_name || "@" + limpo}.`);
      setNick("");
      carregarSocial(true);
    } catch (e) {
      mostrarToast(e.message);
    } finally {
      setConvidando(false);
    }
  };

  const agir = async (fn, id, msg) => {
    try { await fn(id); mostrarToast(msg); carregarSocial(true); }
    catch (e) { mostrarToast("Não foi possível concluir."); }
  };

  return (
    <div className="conexoes">
      <div className="field">
        <label htmlFor="con-nick">Adicionar amigo pelo @nick</label>
        <div className="name-row">
          <span className="nick-prefix">@</span>
          <input
            id="con-nick"
            className="con-nome"
            value={nick}
            onChange={(e) => setNick(limparNick(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && convidar()}
            placeholder="nick_do_amigo"
            autoCapitalize="none"
          />
          <button className="btn-fetch" onClick={convidar} disabled={convidando}>Convidar</button>
        </div>
      </div>

      {recebidos.length > 0 && (
        <>
          <p className="con-sec">Convites recebidos</p>
          {recebidos.map((a) => (
            <div className="con-item" key={a.id}>
              <span className="con-nome">{nomeDe(a.de)}</span>
              <button className="con-btn" onClick={() => agir(social.aceitarAmizade, a.id, "Amizade aceita!")}>Aceitar</button>
              <button className="con-btn" onClick={() => agir(social.removerAmizade, a.id, "Convite recusado.")}>Recusar</button>
            </div>
          ))}
        </>
      )}

      {enviados.length > 0 && (
        <>
          <p className="con-sec">Convites enviados</p>
          {enviados.map((a) => (
            <div className="con-item" key={a.id}>
              <span className="con-nome">{nomeDe(a.para)}</span>
              <span className="con-ult mono">aguardando</span>
              <button className="con-btn" onClick={() => agir(social.removerAmizade, a.id, "Convite cancelado.")}>Cancelar</button>
            </div>
          ))}
        </>
      )}

      <div className="views-box mono">👁 {visitas} visualizações na sua estante</div>

      <p className="con-sec">Amigos {aceitos.length > 0 && `· ${aceitos.length}`}</p>
      {aceitos.length === 0 ? (
        <p className="con-vazio">Nenhum amigo ainda. Convide alguém pelo @nick acima.</p>
      ) : (
        aceitos.map((a) => {
          const uid = social.outroLado(a, meuId);
          return (
            <div className="con-item" key={a.id}>
              <span className="con-nome">{nomeDe(uid)}</span>
              <button className="con-btn" onClick={() => abrirPerfilAmigo(uid, nomeDe(uid))}>
                <IconPerfil /> Ver perfil
              </button>
              <button className="con-btn" onClick={() => abrirEstanteAmigo(uid, nomeDe(uid))}>
                <IconLivroFechado /> Ver estante
              </button>
              <button
                className={`con-btn ${naoLidas.includes(uid) ? "pulsa" : ""}`}
                onClick={() => abrirChat("amigo", uid, nomeDe(uid))}
              >
                <IconChatBalao /> Chat{naoLidas.includes(uid) ? " ●" : ""}
              </button>
              <button className="con-btn" onClick={() => agir(social.removerAmizade, a.id, "Amizade desfeita.")}>Remover</button>
              <p className="con-ult">{textoAtividade(uid)}</p>
            </div>
          );
        })
      )}
    </div>
  );
}
