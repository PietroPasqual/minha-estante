import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";
import { recusaDeIdentidade } from "../../lib/moderacao";

// ---------- Criar um grupo ----------
// Era a metade de cima da aba Grupos. A aba saiu (os grupos já aparecem
// na lista ao lado, junto dos amigos), e criar um grupo é fazer conexão
// — mesma coisa que convidar pelo @nick, então mora no mesmo painel.
export default function NovoGrupo() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const mostrarToast = useStore((s) => s.mostrarToast);

  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [emoji, setEmoji] = useState("📚");
  const [convidados, setConvidados] = useState([]);
  const [salvando, setSalvando] = useState(false);

  const amigos = amizades
    .filter((a) => a.status === "aceita")
    .map((a) => social.outroLado(a, user?.id));

  const alternarConvidado = (uid) =>
    setConvidados((c) => (c.includes(uid) ? c.filter((x) => x !== uid) : [...c, uid]));

  const criar = async () => {
    if (!nome.trim()) {
      mostrarToast("Dê um nome ao grupo.");
      return;
    }

    // O nome do grupo aparece para todo membro, e um convite leva ele
    // junto. Mesma regra do @nick e da bio.
    const recusa = recusaDeIdentidade("O nome do grupo", nome.trim());
    if (recusa) {
      mostrarToast(recusa);
      return;
    }
    setSalvando(true);
    try {
      await social.criarGrupo(nome.trim(), emoji, user.id, convidados);
      mostrarToast("Grupo criado!");
      setNome("");
      setConvidados([]);
      setCriando(false);
      carregarSocial(true);
    } catch (e) {
      mostrarToast("Não foi possível criar o grupo.");
    } finally {
      setSalvando(false);
    }
  };

  if (!criando) {
    return (
      <button className="add-btn" onClick={() => setCriando(true)}>
        + Novo grupo
      </button>
    );
  }

  return (
    <div className="field">
      <label htmlFor="g-nome">Nome do grupo</label>
      <div className="name-row">
        <input
          className="con-nome grupo-emoji-input"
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
          autoFocus
        />
      </div>
      {amigos.length > 0 && (
        <>
          <span className="rotulo-grupo" id="g-convidar" style={{ marginTop: 10 }}>
            Convidar amigos
          </span>
          <div className="chips" role="group" aria-labelledby="g-convidar">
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
        <button className="btn-fetch" onClick={criar} disabled={salvando}>
          {salvando ? "Criando…" : "Criar grupo"}
        </button>
        <button className="btn-ghost" onClick={() => setCriando(false)}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
