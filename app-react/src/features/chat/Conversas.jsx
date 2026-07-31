import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { outroLado } from "../../services/socialService";
import Conversa from "./Conversa";

// ---------- Área de conversas ----------
// Duas colunas, como Discord/WhatsApp Web: quem você conversa fica numa
// lista fixa à esquerda e a conversa escolhida ocupa o resto. No celular
// não cabem as duas, então a lista dá lugar à conversa e o botão "←" do
// topo dela traz a lista de volta.
export default function Conversas() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const grupos = useStore((s) => s.grupos);
  const nomes = useStore((s) => s.nomes);
  const naoLidas = useStore((s) => s.naoLidas);
  const chatAberto = useStore((s) => s.chatAberto);
  const abrirChat = useStore((s) => s.abrirChat);
  const carregarSocial = useStore((s) => s.carregarSocial);

  useEffect(() => { carregarSocial(); }, [carregarSocial]);

  const meuId = user?.id;
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";

  const amigos = amizades
    .filter((a) => a.status === "aceita")
    .map((a) => {
      const uid = outroLado(a, meuId);
      return { chave: "amigo:" + uid, tipo: "amigo", id: uid, nome: nomeDe(uid), avatarUrl: nomes[uid]?.avatarUrl };
    });

  const salas = grupos.map((g) => ({
    chave: "grupo:" + g.id, tipo: "grupo", id: g.id, nome: g.nome, emoji: g.emoji || "📚",
  }));

  const vazio = !amigos.length && !salas.length;

  const Item = ({ c }) => {
    const ativo = chatAberto && chatAberto.tipo === c.tipo && chatAberto.id === c.id;
    const naoLida = c.tipo === "amigo" && naoLidas.includes(c.id);
    return (
      <button
        className={`side-item ${ativo ? "ativo" : ""}`}
        onClick={() => abrirChat(c.tipo, c.id, c.nome)}
        aria-current={ativo ? "true" : undefined}
      >
        <span className="side-ini display" aria-hidden="true">
          {c.tipo === "grupo"
            ? c.emoji
            : c.avatarUrl
              ? <img src={c.avatarUrl} alt="" />
              : (c.nome.trim()[0] || "?").toUpperCase()}
        </span>
        <span className="side-nome">{c.nome}</span>
        {naoLida && <span className="side-dot" aria-label="mensagem não lida" />}
      </button>
    );
  };

  if (vazio) {
    return (
      <p className="con-vazio" style={{ marginTop: 16 }}>
        Você ainda não tem com quem conversar — adicione um amigo pelo @nick ou crie um grupo.
      </p>
    );
  }

  return (
    <div className={`social-layout conversas ${chatAberto ? "com-conversa" : ""}`}>
      <aside className="social-side">
        {amigos.length > 0 && (
          <>
            <h4>Amigos</h4>
            {amigos.map((c) => <Item c={c} key={c.chave} />)}
          </>
        )}
        {salas.length > 0 && (
          <>
            <h4>Grupos</h4>
            {salas.map((c) => <Item c={c} key={c.chave} />)}
          </>
        )}
      </aside>

      <section className="social-main">
        <Conversa />
      </section>
    </div>
  );
}
