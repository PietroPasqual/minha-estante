import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import { outroLado } from "../../services/socialService";
import { fmtChap, tempoRel, atividadeDe, tipoDe } from "../../lib/helpers";
import Conversa from "./Conversa";
import Convites from "../social/Amigos";
import Avatar from "../../components/Avatar";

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
  const fecharChat = useStore((s) => s.fecharChat);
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
        // A moldura e a cor de quem está do outro lado. Vêm do
        // `nomesDe`, que já as traz — ver o critério daquela lista.
        moldura: nomes[uid]?.moldura,
        cor: nomes[uid]?.cor,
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
        {/* ---------- a mesma bolinha serve duas coisas ----------
            Numa conversa de GRUPO ela mostra o emoji escolhido, que não
            é a foto de ninguém — por isso o `Avatar` cobre só o ramo da
            pessoa. A classe é a mesma nos dois, então a fileira continua
            alinhada, e a moldura (Fase 2) chega a quem tem rosto sem
            precisar decidir o que fazer com um grupo. */}
        {c.tipo === "grupo" ? (
          <span className="side-ini display" aria-hidden="true">
            {c.emoji}
          </span>
        ) : (
          <Avatar
            classe="side-ini display"
            url={c.avatarUrl}
            nome={c.nome}
            moldura={c.moldura}
            corMoldura={c.molduraCor}
            cor={c.cor}
          />
        )}
        <span className="side-txt">
          <span className="side-nome">{c.nome}</span>
          {c.sub && <span className="side-sub">{c.sub}</span>}
        </span>
        {naoLida && <span className="side-dot" aria-label="mensagem não lida" />}
      </button>
    );
  };

  const semNinguem = !amigos.length && !salas.length;
  // Convites que esperam resposta SUA: o número vai no botão "+ Amigo",
  // que é a porta para a tela onde eles estão.
  const convitesPendentes = amizades.filter(
    (a) => a.status === "pendente" && a.para === meuId
  ).length;

  // ---------- por que `h2`, e por que a classe ----------
  // Medida a árvore de títulos da tela Social no navegador, ela era:
  // `h1 "Estanty"` e, direto, `h4 "Amigos"`. Dois níveis pulados, e
  // "Convites recebidos" nem era título — era um `<p>`. Quem navega por
  // cabeçalho (o gesto mais comum de leitor de tela numa página longa)
  // saltava de "Estanty" para um nível 4 e não achava o bloco de
  // convites de jeito nenhum.
  //
  // Os quatro blocos desta tela são irmãos e ficam sob o `h1` do
  // cabeçalho, então são `h2`. E o estilo passou a vir de CLASSE e não da
  // tag: o nível de um título é semântica, o tamanho dele é desenho, e
  // amarrar os dois foi o que fez a correção do nível virar uma mudança
  // de CSS em quatro seletores.
  return (
    <div className={`social-layout conversas ${chatAberto ? "com-conversa" : ""}`}>
      {/* sem ninguém na lista a coluna só ocuparia espaço: aí o convite
          pelo @nick, que é o que resolve, fica com a tela toda */}
      {!semNinguem && (
        <aside className="social-side">
          {/* No PC a lista é o menu da tela: as duas portas de "fazer
              conexão" (convidar pelo @nick, criar grupo) ficam aqui em
              cima, sempre à mão, e levam ao painel da direita. No celular
              o painel já vem abaixo da lista, então não aparecem. */}
          <div className="side-acoes">
            <button type="button" className="side-acao" onClick={fecharChat}>
              + Amigo
              {convitesPendentes > 0 && (
                <span
                  className="con-badge"
                  aria-label={`${convitesPendentes} convite${convitesPendentes > 1 ? "s" : ""} esperando resposta`}
                >
                  {convitesPendentes}
                </span>
              )}
            </button>
            <button type="button" className="side-acao" onClick={fecharChat}>
              + Grupo
            </button>
          </div>
          {amigos.length > 0 && (
            <>
              <h2 className="social-side-titulo">Amigos</h2>
              {amigos.map((c) => (
                <Item c={c} key={c.chave} />
              ))}
            </>
          )}
          {salas.length > 0 && (
            <>
              <h2 className="social-side-titulo">Grupos</h2>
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
