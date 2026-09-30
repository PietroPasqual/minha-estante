import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { limparNick } from "../../lib/helpers";
import { IconOlho } from "../../components/Icons";
import NovoGrupo from "./NovoGrupo";
import SugestoesCard from "./SugestoesCard";
import NomeComSelo from "../../components/NomeComSelo";
import { insigniasGuardadas } from "../../lib/insignias";

// ---------- Convites (o miolo da aba Amigos quando não há conversa) ----------
// Era uma aba inteira que repetia a lista de amigos já mostrada ao lado.
// Sobrou o que só existe aqui: convidar pelo @nick e responder convites.
// Ver perfil, ver estante e desfazer a amizade agora ficam no topo da
// conversa e no perfil da pessoa, onde há contexto de quem é.
export default function Amigos() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const visitas = useStore((s) => s.visitas);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const responderAmizade = useStore((s) => s.responderAmizade);
  const mostrarToast = useStore((s) => s.mostrarToast);

  const [nick, setNick] = useState("");
  const [convidando, setConvidando] = useState(false);

  const meuId = user?.id;
  const aceitos = amizades.filter((a) => a.status === "aceita");
  const recebidos = amizades.filter((a) => a.status === "pendente" && a.para === meuId);
  const enviados = amizades.filter((a) => a.status === "pendente" && a.de === meuId);
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";
  // O convite mostra quem é a pessoa; o selo e a cor são parte disso
  // agora. Sem título escolhido não sai nada, que é o padrão da aba.
  const seloDe = (uid) => ({
    titulo: (nomes[uid] && nomes[uid].titulo) || null,
    cor: (nomes[uid] && nomes[uid].cor) || null,
    insignias: insigniasGuardadas(nomes[uid] && nomes[uid].insignias),
  });

  const convidar = async () => {
    const limpo = limparNick(nick);
    if (limpo.length < 3) {
      mostrarToast("Digite o @nick da pessoa (3+ caracteres).");
      return;
    }
    setConvidando(true);
    try {
      const achado = await social.convidarPorNick(limpo, user?.id);
      mostrarToast(`Convite enviado para ${achado.display_name || "@" + limpo}.`);
      setNick("");
      carregarSocial(true);
    } catch (e) {
      mostrarToast(e.message);
    } finally {
      setConvidando(false);
    }
  };

  // Quem muda a lista é o store (`responderAmizade`); aqui só sai o
  // elogio quando deu certo. O aviso de erro sai de lá, junto do motivo.
  const responder = async (id, aceitar, msg) => {
    if (await responderAmizade(id, aceitar)) mostrarToast(msg);
  };

  return (
    <div className="conexoes">
      {/* ACIMA do @nick, e de propósito: o campo abaixo só serve para
          quem já sabe o nome de alguém, e este cartão é a única porta
          do app que não exige isso. Ele se esconde sozinho quando não
          há o que sugerir, então não custa espaço a quem não tem. */}
      <SugestoesCard />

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
          <button className="btn-fetch" onClick={convidar} disabled={convidando}>
            Convidar
          </button>
        </div>
      </div>

      {/* criar grupo é fazer conexão, igual convidar pelo @nick: veio da
          aba Grupos, que saiu de cima porque os grupos já estão na lista */}
      <NovoGrupo />

      {recebidos.length > 0 && (
        <>
          <h2 className="con-sec">Convites recebidos</h2>
          {recebidos.map((a) => (
            <div className="con-item" key={a.id}>
              <NomeComSelo
                className="con-nome-caixa"
                classeNome="con-nome"
                nome={nomeDe(a.de)}
                {...seloDe(a.de)}
              />
              <button className="con-btn" onClick={() => responder(a.id, true, "Amizade aceita!")}>
                Aceitar
              </button>
              <button
                className="con-btn"
                onClick={() => responder(a.id, false, "Convite recusado.")}
              >
                Recusar
              </button>
            </div>
          ))}
        </>
      )}

      {enviados.length > 0 && (
        <>
          <h2 className="con-sec">Convites enviados</h2>
          {enviados.map((a) => (
            <div className="con-item" key={a.id}>
              <NomeComSelo
                className="con-nome-caixa"
                classeNome="con-nome"
                nome={nomeDe(a.para)}
                {...seloDe(a.para)}
              />
              <span className="con-ult mono">aguardando</span>
              <button
                className="con-btn"
                onClick={() => responder(a.id, false, "Convite cancelado.")}
              >
                Cancelar
              </button>
            </div>
          ))}
        </>
      )}

      <div className="views-box mono">
        <IconOlho /> {visitas} visualizações na sua estante
      </div>

      {/* "ao lado" só vale no PC: no celular a lista fica acima */}
      <p className="con-vazio">
        {aceitos.length === 0
          ? "Nenhum amigo ainda. Convide alguém pelo @nick acima."
          : "Escolha alguém na lista para conversar."}
      </p>
    </div>
  );
}
