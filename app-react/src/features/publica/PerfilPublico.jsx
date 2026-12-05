import { useEffect, useState } from "react";
import {
  estantePorNick,
  perfilPorNick,
  PerfilPublicoIndisponivel,
} from "../../services/publicaService";
import Marca from "../../components/Marca";
import Avatar from "../../components/Avatar";
import NomeComSelo from "../../components/NomeComSelo";
import DestaquesCard from "../perfil/DestaquesCard";
import NivelBarra from "../perfil/NivelBarra";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { insigniasGuardadas } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";
import PrateleiraPublica from "./PrateleiraPublica";
import "../perfil/perfil.css";
import "./publica.css";

// ---------- o endereço do perfil não vai para o buscador ----------
// O servidor já manda `X-Robots-Tag: noindex` para estanty.com.br/<nick>
// (functions/_middleware.js). Esta meta é a mesma tranca do lado de cá,
// para o robô que lê o HTML depois de rodar o JavaScript e ignora o
// cabeçalho. Ser achado pelo @ é o recurso; ser achado pelo Google, não
// — quem marcou "Qualquer pessoa" pensou em quem usa o Estanty.
function useSemIndice(nick, nome) {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  useEffect(() => {
    const antes = document.title;
    document.title = nome ? `${nome} (@${nick}) · Estanty` : `@${nick} · Estanty`;
    return () => {
      document.title = antes;
    };
  }, [nick, nome]);
}

// ---------- o perfil de alguém, para quem não tem conta ----------
// estanty.com.br/<nick> aberto sem sessão: o visitante vê o perfil como
// um amigo veria a vitrine — só leitura, e só o que a pessoa marcou
// "Qualquer pessoa" em Configurações → Privacidade (ver
// supabase/perfil-sem-login.sql). Nada aqui entra na conta de ninguém.
//
// `aoEntrar(modo)` leva à porta de entrada ("login" ou "cadastro"). O
// caminho fica na barra, e depois de entrar o perfil abre DENTRO do app
// (hooks/usePerfilPorEndereco.js), com seguir, amizade e o resto.
//
// `aoIndisponivel` é a volta ao comportamento de antes, quando o banco
// ainda não tem a função: a porta de entrada com o aviso do @.
export default function PerfilPublico({ nick, aoEntrar, aoIndisponivel }) {
  const [estado, setEstado] = useState("carregando"); // carregando | ok | fechado | erro
  const [perfil, setPerfil] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [obras, setObras] = useState([]);
  const [estante, setEstante] = useState("carregando"); // carregando | ok | erro

  useSemIndice(nick, perfil?.nome);
  // O "carregando" volta aqui, no gesto, e não dentro dos efeitos: o
  // primeiro já nasce carregando, e só o "Tentar de novo" pede outra ida.
  const tentarDeNovo = () => {
    setEstado("carregando");
    setEstante("carregando");
    setTentativa((n) => n + 1);
  };

  useEffect(() => {
    let vivo = true;
    perfilPorNick(nick)
      .then((p) => {
        if (!vivo) return;
        setPerfil(p);
        setEstado(p ? "ok" : "fechado");
      })
      .catch((e) => {
        if (!vivo) return;
        if (e instanceof PerfilPublicoIndisponivel) aoIndisponivel?.();
        else setEstado("erro");
      });
    return () => {
      vivo = false;
    };
    // `aoIndisponivel` muda a cada render do App; a pergunta é pelo @.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nick, tentativa]);

  const aberta = Boolean(perfil?.estanteAberta);
  useEffect(() => {
    if (!aberta) return;
    let vivo = true;
    estantePorNick(nick)
      .then((lista) => {
        if (!vivo) return;
        setObras(lista);
        setEstante("ok");
      })
      .catch(() => vivo && setEstante("erro"));
    return () => {
      vivo = false;
    };
  }, [nick, aberta, tentativa]);

  const cor = perfil?.cor || null;

  return (
    <div id="app-view" className={`publica ${classeDeAcento(cor)}`} style={estiloDeAcento(cor)}>
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
          <div className="user-row">
            <span className="spacer" />
            <span className="user-actions">
              <button type="button" className="logout-btn" onClick={() => aoEntrar("login")}>
                Entrar
              </button>
            </span>
          </div>
        </div>
      </header>

      <main className="container">
        {estado === "carregando" && <div className="loading mono">carregando…</div>}

        {estado === "fechado" && (
          <div className="empty">
            <div className="kao">(・_・;)</div>
            <h1 className="big display">Perfil não encontrado</h1>
            <p>O @{nick} não existe, ou o perfil só abre para quem tem conta no Estanty.</p>
            <div className="perfil-publico-acoes">
              <button type="button" className="btn-primary" onClick={() => aoEntrar("login")}>
                Entrar para ver
              </button>
              <button type="button" className="btn-ghost" onClick={() => aoEntrar("cadastro")}>
                Criar conta
              </button>
            </div>
          </div>
        )}

        {estado === "erro" && (
          <div className="empty">
            <div className="kao">(×_×)</div>
            <h1 className="big display">Não consegui abrir o perfil</h1>
            <p>Pode ser a conexão. Tente de novo em instantes.</p>
            <div className="perfil-publico-acoes">
              <button type="button" className="btn-primary" onClick={tentarDeNovo}>
                Tentar de novo
              </button>
            </div>
          </div>
        )}

        {estado === "ok" && perfil && (
          <div className="perfil-page perfil-publico">
            <section className="perfil-card">
              <span className="perfil-handle">Leitor</span>
              <div className="perfil-hero-top">
                <Avatar
                  classe="perfil-avatar nao-clicavel"
                  url={perfil.avatarUrl}
                  nome={perfil.nome}
                  moldura={perfil.moldura}
                  corMoldura={perfil.molduraCor}
                  cor={perfil.cor}
                  animarMoldura
                />
                <div className="perfil-hero-texto">
                  <h1 className="perfil-hero-nome display">
                    <NomeComSelo
                      className="empilhado"
                      nome={perfil.nome}
                      nick={perfil.nick}
                      titulo={perfil.titulo}
                      insignias={insigniasGuardadas(perfil.insignias)}
                      status={statusEmUso(perfil)}
                    />
                  </h1>
                </div>
              </div>
              {perfil.bio && <p className="perfil-bio">{perfil.bio}</p>}
              <NivelBarra totais={perfil.totais} mostrar={perfil.mostrarNivel} />
            </section>

            {/* ---------- o convite ----------
                Quem chega por um link de perfil quase nunca tem conta: é
                a pessoa divulgando o Estanty por conta própria. O convite
                vem ANTES da estante, e não no fim de 700 obras. */}
            <section className="perfil-card perfil-publico-convite">
              <p>
                Monte a sua estante no Estanty: mangás, animes, livros, séries e filmes, com o
                capítulo onde você parou.
              </p>
              <div className="perfil-publico-acoes">
                <button type="button" className="btn-primary" onClick={() => aoEntrar("cadastro")}>
                  Criar minha conta
                </button>
                <button type="button" className="btn-ghost" onClick={() => aoEntrar("login")}>
                  Já tenho conta
                </button>
              </div>
            </section>

            {aberta ? (
              <>
                {estante === "carregando" && (
                  <div className="loading mono">carregando a estante…</div>
                )}
                {estante === "erro" && (
                  <section className="perfil-card">
                    <p className="perfil-publico-aviso">
                      Não consegui carregar a estante agora.{" "}
                      <button type="button" className="link-btn" onClick={tentarDeNovo}>
                        Tentar de novo
                      </button>
                    </p>
                  </section>
                )}
                {estante === "ok" && !obras.length && (
                  <section className="perfil-card">
                    <p className="perfil-publico-aviso">A estante ainda está vazia.</p>
                  </section>
                )}
                {estante === "ok" && obras.length > 0 && (
                  <>
                    {/* As capas da vitrine saem da estante que já desceu:
                        nenhum dado a mais viaja por causa dela. */}
                    <DestaquesCard ids={perfil.destaques} obras={obras} />
                    <PrateleiraPublica obras={obras} />
                  </>
                )}
              </>
            ) : (
              // A estante em "Amigos" ou "Só eu": dizer que ela existe e
              // é fechada, e não fingir uma estante vazia.
              <section className="perfil-card">
                <span className="perfil-handle alt">Estante</span>
                <p className="perfil-publico-aviso">
                  A estante de {perfil.nome} não é aberta a todos. Entre no Estanty para pedir
                  amizade.
                </p>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
