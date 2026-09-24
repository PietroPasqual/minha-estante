import { useEffect, useMemo, useState } from "react";
import { estantePublica, aparenciaPublica } from "../../services/publicaService";
import { registrarVisitaShare } from "../../services/socialService";
import { fmtChap, tipoDe, statusLabel, tempoRel, totalLido } from "../../lib/helpers";
import { combinaComBusca } from "../../lib/filtros";
import { tagsVisiveis } from "../../lib/arquivo";
import { IconeTipo, IconEstrela } from "../../components/Icons";
import Capa from "../../components/Capa";
import Marca from "../../components/Marca";
import NomeComSelo from "../../components/NomeComSelo";
import DestaquesCard from "../perfil/DestaquesCard";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { insigniasGuardadas } from "../../lib/insignias";

// ---------- Estante pública (?share=...) ----------
// Aberta por link, sem login. Só leitura.
export default function EstantePublica({ shareId }) {
  const [obras, setObras] = useState([]);
  const [dono, setDono] = useState("");
  const [estado, setEstado] = useState("carregando"); // carregando | ok | vazia
  const [busca, setBusca] = useState("");
  // ---------- a aparência de quem é dono do link ----------
  // `{}` é "sem nenhuma", e é o estado em que a tela fica se a função
  // não existir (banco sem a migração) ou se o link estiver desligado —
  // nos três casos a estante abre igual à de sempre.
  const [aparencia, setAparencia] = useState({});

  // ---------- por que a busca é aqui, e não no banco ----------
  // A estante pública já desce INTEIRA numa chamada só (a
  // `estante_publica` não pagina), então filtrar no navegador não custa
  // requisição nenhuma. A maior estante do projeto tem 736 obras: um
  // `filter` sobre isso é instantâneo, e buscar no servidor obrigaria a
  // uma ida por tecla digitada.
  //
  // Sem reordenar: a `estante_publica` não tem `order by`, então a ordem
  // que chega é a única que existe. Reordenar aqui faria a lista pular
  // de lugar quando alguém apagasse o que digitou.
  const mostradas = useMemo(
    () => (busca.trim() ? obras.filter((o) => combinaComBusca(o, busca, tagsVisiveis)) : obras),
    [obras, busca]
  );

  // Consulta própria, e de propósito: a `estante_publica` devolve uma
  // linha por obra, e pendurar quatro campos de perfil nela repetiria os
  // quatro em cada uma das centenas. Ver a seção 5 do
  // supabase/aparencia-perfil.sql.
  //
  // Falha em silêncio (o serviço devolve `null`): a estante é o que a
  // pessoa veio ver, e não conseguir a cor não pode derrubá-la.
  useEffect(() => {
    let vivo = true;
    // Carimbado com o `shareId`: dois links abertos em sequência não
    // podem deixar a aparência do primeiro pintar o segundo.
    aparenciaPublica(shareId).then((a) => vivo && setAparencia({ de: shareId, ...(a || {}) }));
    return () => {
      vivo = false;
    };
  }, [shareId]);

  const daPessoa = aparencia.de === shareId ? aparencia : {};
  const destaque = estiloDeAcento(daPessoa.cor);

  useEffect(() => {
    let vivo = true;
    registrarVisitaShare(shareId);
    estantePublica(shareId)
      .then((lista) => {
        if (!vivo) return;
        if (!lista.length) {
          setEstado("vazia");
          return;
        }
        setObras(lista);
        setDono(lista[0].dono || "Leitor");
        setEstado("ok");
      })
      .catch(() => vivo && setEstado("vazia"));
    return () => {
      vivo = false;
    };
  }, [shareId]);

  return (
    <div id="app-view" className={`publica ${classeDeAcento(daPessoa.cor)}`} style={destaque}>
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
          <div className="user-row">
            <span className="user-badge">
              <span className="user-badge-label" id="user-badge-label">
                Estante de
              </span>
              <NomeComSelo
                classeNome="display"
                idNome="user-name"
                nome={dono || "…"}
                titulo={daPessoa.titulo || null}
                insignias={insigniasGuardadas(daPessoa.insignias)}
              />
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
            <div className="big display">Estante não encontrada</div>
            <p>O link pode estar errado, a estante foi desativada ou ainda está vazia.</p>
          </div>
        )}

        {estado === "ok" && (
          <>
            {/* As capas saem dos uuid resolvidos contra a lista que já
                desceu — nenhum dado a mais viaja por causa da vitrine.
                Obra apagada, arquivada ou desfavoritada não está na
                lista, e o item some sozinho. */}
            <DestaquesCard ids={daPessoa.destaques} obras={obras} />
            {/* ---------- 177.363 px de rolagem, e nenhuma busca ----------
                Medido na maior estante pública do projeto: para chegar ao
                fim dela era preciso rolar o equivalente a 46 telas de
                celular, sem nenhuma forma de procurar. O dono conhece a
                própria estante; quem abre o link, não. */}
            <div className="publica-busca">
              <input
                className="publica-search"
                type="search"
                placeholder="Buscar nome, #tag ou pasta…"
                aria-label="Buscar obra nesta estante"
                autoComplete="off"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>

            {/* O número acompanha o filtro: dizer "736 obras" com quatro
                cartões na tela é a mesma mentira que a estante privada já
                tinha corrigido na `Toolbar`. */}
            <p className="publica-numeros mono" role="status">
              {busca.trim()
                ? `${mostradas.length} de ${obras.length} obras`
                : `${obras.length} obras${totalLido(obras) ? ` · ${totalLido(obras)} lidos` : ""}`}
            </p>

            {busca.trim() && !mostradas.length && (
              <div className="empty">
                <div className="kao">(・_・?)</div>
                <div className="big display">Nada com esse nome</div>
                <p>Procure por outro trecho, por uma #tag ou pelo nome de uma pasta.</p>
              </div>
            )}

            <div className="cards">
              {mostradas.map((o) => (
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
