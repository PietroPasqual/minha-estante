import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { IconPerfil, IconTrofeu } from "../../components/Icons";
import Modulo from "./Modulo";
import Avatar from "../../components/Avatar";

// ---------- Amigos reais: foto, nome e um atalho pro perfil ----------
// Só "ver perfil": conversar e ver a estante são coisas da aba Social,
// e aqui o cartão é uma vitrine, não um painel de controle.
export default function AmigosCard() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const abrirPerfilAmigo = useStore((s) => s.abrirPerfilAmigo);
  const abrirRanking = useStore((s) => s.abrirRanking);

  useEffect(() => {
    carregarSocial();
  }, [carregarSocial]);

  const meuId = user?.id;
  const aceitos = amizades.filter((a) => a.status === "aceita");
  const nomeDe = (uid) => (nomes[uid] && nomes[uid].nome) || "Leitor";

  return (
    <Modulo
      id="amigos"
      alca="Amigos"
      titulo={<>Quem você acompanha {aceitos.length > 0 && `(${aceitos.length})`}</>}
      acao={
        aceitos.length > 0 ? (
          <button className="perfil-pill" onClick={abrirRanking}>
            <IconTrofeu /> Ver ranking
          </button>
        ) : null
      }
    >
      {aceitos.length === 0 ? (
        <p className="perfil-empty">
          Nenhum amigo ainda — adicione alguém pelo @nick na aba Social.
        </p>
      ) : (
        <div className="perfil-friends">
          {aceitos.map((a) => {
            const uid = social.outroLado(a, meuId);
            const nome = nomeDe(uid);
            const avatarUrl = nomes[uid]?.avatarUrl;
            return (
              <div className="perfil-friend-card" key={a.id}>
                <Avatar
                  classe="perfil-avatar-circle perfil-avatar-sm"
                  url={avatarUrl}
                  nome={nome}
                  moldura={nomes[uid]?.moldura}
                  corMoldura={nomes[uid]?.molduraCor}
                  cor={nomes[uid]?.cor}
                />
                <div className="perfil-friend-info">
                  <span className="perfil-friend-nome">{nome}</span>
                </div>
                <div className="perfil-friend-actions">
                  <button
                    className="perfil-pill social"
                    onClick={() => abrirPerfilAmigo(uid, nome)}
                  >
                    <IconPerfil /> Ver perfil
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modulo>
  );
}
