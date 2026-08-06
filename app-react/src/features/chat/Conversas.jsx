import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { outroLado } from "../../services/socialService";
import { fmtChap, tempoRel, atividadeDe, tipoDe } from "../../lib/helpers";
import Conversa from "./Conversa";
import Convites from "../social/Amigos";

// ---------- Aba Amigos ----------
// Duas colunas, como Discord/WhatsApp Web: quem você conversa fica numa
// lista fixa à esquerda; ao lado, a conversa escolhida — ou, quando não
// há nenhuma, os convites e o campo de adicionar pelo @nick. Antes isso
// eram duas abas separadas repetindo a mesma lista de gente. No celular
// não cabem as duas colunas, então a lista dá lugar à conversa e o "←"
// do topo dela traz a lista de volta.
export default function Conversas() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const grupos = useStore((s) => s.grupos);
  const nomes = useStore((s) => s.nomes);
  const naoLidas = useStore((s) => s.naoLidas);
  const atividade = useStore((s) => s.atividade);
  const chatAberto = useStore((s) => s.chatAberto);
  const abrirChat = useStore((s) => s.abrirChat);
  const carregarSocial = useStore((s) => s.carregarSocial);

  useEffect(() => {
    carregarSocial();
  }, [carregarSocial]);

  const meuId = user?.id;
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";

  // a linha de baixo do item conta o que a pessoa está lendo — é a mesma
  // informação que antes vivia na lista repetida da aba Amigos
  const lendo = (uid) => {
    const u = atividade[uid];
    if (!u) return null;
    return `${atividadeDe(u.status, u).emoji} ${u.name} · ${tipoDe(u).unidade} ${fmtChap(u.chapter)} · ${tempoRel(u.updated_at)}`;
  };

  const amigos = amizades
    .filter((a) => a.status === "aceita")
    .map((a) => {
      const uid = outroLado(a, meuId);
      return {
        chave: "amigo:" + uid,
        tipo: "amigo",
        id: uid,
        nome: nomeDe(uid),
        avatarUrl: nomes[uid]?.avatarUrl,
        sub: lendo(uid),
      };
    });

  const salas = grupos.map((g) => ({
    chave: "grupo:" + g.id,
    tipo: "grupo",
    id: g.id,
    nome: g.nome,
    emoji: g.emoji || "📚",
  }));

  const Item = ({ c }) => {
    const ativo = chatAberto && chatAberto.tipo === c.tipo && chatAberto.id === c.id;
    const naoLida = c.tipo === "amigo" && naoLidas.includes(c.id);
    return (
      <button
        className={`side-item ${ativo ? "ativo" : ""} ${c.sub ? "com-sub" : ""}`}
        onClick={() => abrirChat(c.tipo, c.id, c.nome)}
        aria-current={ativo ? "true" : undefined}
      >
        <span className="side-ini display" aria-hidden="true">
          {c.tipo === "grupo" ? (
            c.emoji
          ) : c.avatarUrl ? (
            <img src={c.avatarUrl} alt="" />
          ) : (
            (c.nome.trim()[0] || "?").toUpperCase()
          )}
        </span>
        <span className="side-txt">
          <span className="side-nome">{c.nome}</span>
          {c.sub && <span className="side-sub">{c.sub}</span>}
        </span>
        {naoLida && <span className="side-dot" aria-label="mensagem não lida" />}
      </button>
    );
  };

  const semNinguem = !amigos.length && !salas.length;

  return (
    <div className={`social-layout conversas ${chatAberto ? "com-conversa" : ""}`}>
      {/* sem ninguém na lista a coluna só ocuparia espaço: aí o convite
          pelo @nick, que é o que resolve, fica com a tela toda */}
      {!semNinguem && (
        <aside className="social-side">
          {amigos.length > 0 && (
            <>
              <h4>Amigos</h4>
              {amigos.map((c) => (
                <Item c={c} key={c.chave} />
              ))}
            </>
          )}
          {salas.length > 0 && (
            <>
              <h4>Grupos</h4>
              {salas.map((c) => (
                <Item c={c} key={c.chave} />
              ))}
            </>
          )}
        </aside>
      )}

      <section className="social-main">{chatAberto ? <Conversa /> : <Convites />}</section>
    </div>
  );
}
