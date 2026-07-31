import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { IconChatBalao } from "../../components/Icons";

// ---------- Aba Grupos ----------
export default function Grupos() {
  const { user, grupos, membrosGrupo, carregarSocial, mostrarToast, abrirChat, amizades, nomes } = useStore();
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [emoji, setEmoji] = useState("📚");
  const [convidados, setConvidados] = useState([]);

  const amigos = amizades
    .filter((a) => a.status === "aceita")
    .map((a) => social.outroLado(a, user.id));

  const alternarConvidado = (uid) =>
    setConvidados((c) => (c.includes(uid) ? c.filter((x) => x !== uid) : [...c, uid]));

  useEffect(() => { carregarSocial(); }, [carregarSocial]);

  const criar = async () => {
    if (!nome.trim()) { mostrarToast("Dê um nome ao grupo."); return; }
    try {
      await social.criarGrupo(nome.trim(), emoji, user.id, convidados);
      mostrarToast("Grupo criado!");
      setNome(""); setConvidados([]); setCriando(false);
      carregarSocial(true);
    } catch (e) {
      mostrarToast("Não foi possível criar o grupo.");
    }
  };

  const sair = async (g) => {
    const souDono = g.dono === user.id;
    try {
      await social.sairDoGrupo(g.id, user.id, souDono);
      mostrarToast(souDono ? "Grupo excluído." : "Você saiu do grupo.");
      carregarSocial(true);
    } catch (e) {
      mostrarToast("Não foi possível concluir.");
    }
  };

  return (
    <div className="conexoes">
      {criando ? (
        <div className="field">
          <label htmlFor="g-nome">Nome do grupo</label>
          <div className="name-row">
            <input
              className="con-nome"
              style={{ maxWidth: 64, textAlign: "center" }}
              value={emoji}
              onChange={(e) => setEmoji(e.target.value.slice(0, 2))}
              aria-label="Emoji do grupo"
            />
            <input
              id="g-nome"
              className="con-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && criar()}
              placeholder="Ex.: Leitores de Manhwa"
              maxLength={30}
            />
          </div>
          {amigos.length > 0 && (
            <>
              <label style={{ marginTop: 10 }}>Convidar amigos</label>
              <div className="chips">
                {amigos.map((uid) => (
                  <button
                    type="button"
                    key={uid}
                    className={`chip ${convidados.includes(uid) ? "on" : ""}`}
                    onClick={() => alternarConvidado(uid)}
                  >
                    {(nomes[uid] && nomes[uid].nome) || "Leitor"}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="grupo-acoes">
            <button className="btn-fetch" onClick={criar}>Criar grupo</button>
            <button className="btn-ghost" onClick={() => setCriando(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <button className="add-btn" onClick={() => setCriando(true)}>+ Novo grupo</button>
      )}

      {grupos.length === 0 ? (
        <p className="con-vazio">Você ainda não participa de nenhum grupo.</p>
      ) : (
        grupos.map((g) => {
          const membros = membrosGrupo[g.id] || [];
          return (
            <div className="grupo-card" key={g.id}>
              <div className="grupo-head">
                <span className="grupo-emoji">{g.emoji || "📚"}</span>
                <span className="grupo-nome">{g.nome}</span>
                {g.dono === user.id && <span className="badge tipo">dono</span>}
              </div>
              <div className="grupo-avatares">
                {membros.slice(0, 6).map((uid) => (
                  <span className="grupo-av display" key={uid} title={(nomes[uid] && nomes[uid].nome) || "Leitor"}>
                    {(((nomes[uid] && nomes[uid].nome) || (uid === user.id ? "Eu" : "?")).trim()[0] || "?").toUpperCase()}
                  </span>
                ))}
                <span className="grupo-membros mono">
                  {membros.length} {membros.length === 1 ? "membro" : "membros"}
                </span>
              </div>
              <div className="grupo-acoes">
                <button className="con-btn" onClick={() => abrirChat("grupo", g.id, g.nome)}><IconChatBalao /> Chat do grupo</button>
                <button className="con-btn" onClick={() => sair(g)}>
                  {g.dono === user.id ? "Excluir" : "Sair"}
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
