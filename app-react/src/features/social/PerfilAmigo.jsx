import { useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as social from "../../services/socialService";
import { estaArquivada } from "../../lib/arquivo";
import { relacaoCom, acaoDeSeguir } from "../../lib/relacao";
import StatsCard from "../perfil/StatsCard";
import { agruparStats } from "../perfil/statsPerfil";
import Capa from "../../components/Capa";
import MenuAcoes from "../../components/MenuAcoes";
import "../perfil/perfil.css";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

const TIPOS_ANIME = ["anime", "serie", "dorama", "filme"];
const TIPOS_MANGA = ["manga", "livro"];

// ---------- Perfil de um amigo (somente leitura) ----------
// Mesmos cartões de estatística/favoritos do seu próprio Perfil, mas
// sem nada editável e sem a sequência (leituras são privadas).
export default function PerfilAmigo() {
  const {
    amigoPerfilAberto,
    fecharPerfilAmigo,
    nomes,
    mostrarToast,
    abrirEstanteAmigo,
    amizades,
    responderAmizade,
    seguindo,
    alternarSeguir,
    user,
    abrirDenuncia,
  } = useCampos(
    "amigoPerfilAberto",
    "fecharPerfilAmigo",
    "nomes",
    "mostrarToast",
    "abrirEstanteAmigo",
    "amizades",
    "responderAmizade",
    "seguindo",
    "alternarSeguir",
    "user",
    "abrirDenuncia"
  );
  const [obras, setObras] = useState(null);
  // desfazer amizade em dois toques: o botão vira "Confirmar?" antes de
  // valer. Era uma linha a mais em cada amigo da lista antiga — aqui está
  // ao lado de quem é a pessoa, e não a um toque de distância por engano.
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    let vivo = true;
    setObras(null);
    social
      .obrasDoAmigo(amigoPerfilAberto.id)
      .then((o) => {
        if (vivo) setObras(o);
      })
      .catch(() => mostrarToast("Não foi possível abrir o perfil."));
    return () => {
      vivo = false;
    };
  }, [amigoPerfilAberto.id, mostrarToast]);

  const info = nomes[amigoPerfilAberto.id] || {};
  const nome = info.nome || amigoPerfilAberto.nome || "Leitor";
  const favoritas = (obras || []).filter((o) => o.favorite && !estaArquivada(o));

  const relacao = relacaoCom(user && user.id, amigoPerfilAberto.id, { amizades, seguindo });
  const botao = acaoDeSeguir(relacao);

  const amizade = amizades.find(
    (a) =>
      a.status === "aceita" && (a.de === amigoPerfilAberto.id || a.para === amigoPerfilAberto.id)
  );

  const desfazer = async () => {
    if (!confirmando) {
      setConfirmando(true);
      return;
    }
    // Mesma porta do aceitar/recusar: quem tira a linha da lista é o
    // store. Antes daqui saía a chamada crua ao serviço mais um
    // `carregarSocial(true)`, e a amizade desfeita voltava à tela se a
    // releitura falhasse — o mesmo defeito do convite aceito.
    if (await responderAmizade(amizade.id, false)) {
      mostrarToast("Amizade desfeita.");
      fecharPerfilAmigo();
    } else {
      setConfirmando(false);
    }
  };

  return (
    <div className="perfil-page">
      <div className="perfil-topbar-row">
        <button className="perfil-voltar" onClick={fecharPerfilAmigo}>
          ← Voltar
        </button>
        {/* O "⋯" fica na barra de cima, longe de "Ver estante" e de
            "Seguir": denunciar é raro e não deve dividir vizinhança com
            o que se toca todo dia. */}
        <MenuAcoes rotulo="Mais ações neste perfil">
          <button
            role="menuitem"
            className="danger"
            onClick={() =>
              abrirDenuncia({ tipo: "perfil", alvoId: amigoPerfilAberto.id, titulo: nome })
            }
          >
            Denunciar perfil
          </button>
        </MenuAcoes>
      </div>

      <section className="perfil-card">
        <span className="perfil-handle">Leitor</span>
        <div className="perfil-hero-top">
          <div className="perfil-avatar" aria-hidden="true" style={{ cursor: "default" }}>
            {info.avatarUrl ? (
              <img src={info.avatarUrl} alt="" />
            ) : (
              <span>{nome.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <div>
            <h2 className="perfil-hero-nome display">{nome}</h2>
            <button
              className="perfil-pill social"
              onClick={() => abrirEstanteAmigo(amigoPerfilAberto.id, nome)}
            >
              Ver estante
            </button>
          </div>
        </div>
        {info.bio && <p className="perfil-bio">{info.bio}</p>}

        {/* Seguir e ser amigo CONVIVEM: são níveis, não alternativas.
            Por isso o botão aparece mesmo para quem já é amigo — a
            regra é uma só e mora em lib/relacao.js.

            Só some enquanto `seguindo` é null (ainda não sei quem eu
            sigo): desenhar antes faria o botão piscar de "Seguir" para
            "Seguindo" assim que a resposta chegasse. */}
        {botao && seguindo !== null && (
          <button
            className={`perfil-seguir ${relacao.euSigo ? "seguindo" : ""}`}
            onClick={() => alternarSeguir(amigoPerfilAberto.id)}
            title={botao.titulo}
            aria-pressed={relacao.euSigo}
          >
            {botao.rotulo}
          </button>
        )}

        {amizade && (
          <button
            className={`perfil-desfazer ${confirmando ? "confirmando" : ""}`}
            onClick={desfazer}
            onBlur={() => setConfirmando(false)}
          >
            {confirmando ? "Confirmar? Desfazer amizade" : "Desfazer amizade"}
          </button>
        )}
      </section>

      {!obras ? (
        <p className="perfil-empty" style={{ marginTop: 20 }}>
          Carregando…
        </p>
      ) : (
        <>
          <StatsCard
            titulo="Anime, séries & filmes"
            dados={agruparStats(obras, TIPOS_ANIME)}
            tipoRef={{ tipo: "anime" }}
            mostrarBotao={false}
          />
          <StatsCard
            titulo="Mangá & livros"
            cor="verde"
            dados={agruparStats(obras, TIPOS_MANGA)}
            tipoRef={{ tipo: "manga" }}
            mostrarBotao={false}
          />

          <section className="perfil-card">
            <span className="perfil-handle alt">Favoritos</span>
            <h3 className="perfil-section-title display">Obras favoritas</h3>
            {favoritas.length === 0 ? (
              <p className="perfil-empty">Nada favoritado ainda.</p>
            ) : (
              <div className="perfil-fav-grid">
                {favoritas.map((o) => (
                  <div className="perfil-fav-item somente-ver" key={o.id}>
                    <Capa url={o.cover_url} nome={o.name} />
                    <span className="perfil-fav-nome">{o.name}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
