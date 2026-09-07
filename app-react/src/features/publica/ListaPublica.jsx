import { useEffect, useState } from "react";
import { listaPublica } from "../../services/colecaoService";
import { fmtChap, tipoDe, statusLabel, tempoRel, totalLido } from "../../lib/helpers";
import { IconeTipo, IconEstrela } from "../../components/Icons";
import Capa from "../../components/Capa";
import Marca from "../../components/Marca";

// ---------- Lista pública (?lista=...) ----------
// O outro lado do link que o botão da pasta gera. Aberta sem login, só
// leitura, e é a MESMA forma da EstantePublica — de propósito: quem
// recebe um link do app deve reconhecer a página, seja ela a estante
// inteira ou uma coleção.
//
// ---------- o que esta tela NÃO tem, e por quê ----------
// Não conta visita. A `registrarVisitaShare` existe para a estante e
// alimenta um contador no perfil; coleção não tem contador, e inventar
// um aqui seria criar um dado que ninguém pediu para ver.
//
// Não mostra anotação, tag nem o link de onde se lê. A função no banco
// nem devolve essas colunas (ver supabase/listas-publicas.sql): o que a
// tela não desenha não sai do banco.
export default function ListaPublica({ shareId }) {
  const [obras, setObras] = useState([]);
  const [dono, setDono] = useState("");
  const [colecao, setColecao] = useState("");
  const [estado, setEstado] = useState("carregando"); // carregando | ok | vazia

  useEffect(() => {
    let vivo = true;
    listaPublica(shareId)
      .then((lista) => {
        if (!vivo) return;
        // Vazio aqui é o caso normal de link morto: a coleção foi
        // despublicada, ou a pasta foi renomeada e nenhuma obra tem mais
        // aquele nome. A função devolve zero linhas nos dois casos, e a
        // tela não tem como (nem deve) distinguir um do outro.
        if (!lista.length) {
          setEstado("vazia");
          return;
        }
        setObras(lista);
        setDono(lista[0].dono || "Leitor");
        setColecao(lista[0].colecao || "Lista");
        setEstado("ok");
      })
      .catch(() => vivo && setEstado("vazia"));
    return () => {
      vivo = false;
    };
  }, [shareId]);

  return (
    <div id="app-view" className="publica">
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
          <div className="user-row">
            <span className="user-badge">
              <span className="user-badge-label" id="user-badge-label">
                Lista de
              </span>
              <span id="user-name" className="display">
                {dono || "…"}
              </span>
            </span>
            <span className="spacer" />
            <span className="user-actions">
              <a className="logout-btn" href={location.pathname}>
                Criar a minha
              </a>
            </span>
          </div>
        </div>
      </header>

      <main className="container">
        {estado === "carregando" && <div className="loading mono">carregando…</div>}

        {estado === "vazia" && (
          <div className="empty">
            <div className="kao">(・_・;)</div>
            <div className="big display">Lista não encontrada</div>
            <p>
              O link pode estar errado, a lista foi despublicada ou a coleção deixou de existir.
            </p>
          </div>
        )}

        {estado === "ok" && (
          <>
            <div className="pasta-header">
              <span className="pasta-title display">{colecao}</span>
              <span className="pasta-count mono">{obras.length} obras</span>
            </div>
            {/* Mesma linha da estante pública, e a mesma classe: era um
                sussurro a 12px com `opacity: .8`, do tamanho de um rodapé
                de depuração, e ela é a única coisa da página que diz o
                TAMANHO do que se está vendo. Ver `.publica-numeros` no
                index.css para o porquê de cor em vez de opacidade. */}
            <p className="publica-numeros mono">
              {totalLido(obras) ? `${totalLido(obras)} lidos` : " "}
            </p>
            <div className="cards">
              {obras.map((o) => (
                <article className={`card st-${o.status}`} key={o.id}>
                  <div className="card-top">
                    <span className={`status-static ${o.status}`}>{statusLabel(o, o.status)}</span>
                    {o.favorite && (
                      <span className="fav-static" role="img" aria-label="Favorito">
                        <IconEstrela className="fav-ico" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <div className="card-main">
                    <Capa url={o.cover_url} nome={o.name} />
                    <div className="card-content">
                      <h3 className="card-title display">{o.name}</h3>
                      <div className="badges">
                        {o.tipo && o.tipo !== "manga" && (
                          <span className="badge tipo">
                            <IconeTipo tipo={o.tipo} /> {tipoDe(o).label}
                          </span>
                        )}
                        {o.rating != null && (
                          <span className="badge rating">★ {fmtChap(o.rating)}/10</span>
                        )}
                      </div>
                      <div className="card-meta">
                        <span className="card-updated mono">{tempoRel(o.updated_at)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="card-bottom">
                    <span className="cap-label">{tipoDe(o).unidade.toUpperCase()}</span>
                    <span className="cap-num-static display">{fmtChap(o.chapter)}</span>
                    {o.last_chapter != null && (
                      <span className="cap-total mono">/ {fmtChap(o.last_chapter)}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
