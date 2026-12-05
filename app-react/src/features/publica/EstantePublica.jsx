import { useEffect, useMemo, useState } from "react";
import { estantePublica, aparenciaPublica } from "../../services/publicaService";
import { registrarVisitaShare } from "../../services/socialService";
import Marca from "../../components/Marca";
import NomeComSelo from "../../components/NomeComSelo";
import DestaquesCard from "../perfil/DestaquesCard";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { insigniasGuardadas } from "../../lib/insignias";
import { indiceDaEstante } from "../../lib/vinculoCatalogo";
import { useCampos } from "../../store/useCampos";
import PrateleiraPublica from "./PrateleiraPublica";
import "./publica.css";

// ---------- Estante pública (?share=...) ----------
// Aberta por link, sem login. Só leitura. A busca, as abas, a lista e a
// grade são a `PrateleiraPublica` — a mesma do perfil aberto pelo
// endereço (estanty.com.br/<nick>).
export default function EstantePublica({ shareId }) {
  const [obras, setObras] = useState([]);
  const [dono, setDono] = useState("");
  const [estado, setEstado] = useState("carregando"); // carregando | ok | vazia
  // ---------- a aparência de quem é dono do link ----------
  // `{}` é "sem nenhuma", e é o estado em que a tela fica se a função
  // não existir (banco sem a migração) ou se o link estiver desligado —
  // nos três casos a estante abre igual à de sempre.
  const [aparencia, setAparencia] = useState({});
  const {
    user,
    perfil,
    obras: minhas,
    importarDoAmigo,
  } = useCampos("user", "perfil", "obras", "importarDoAmigo");

  // Só para quem abriu o link logado: a estante dele já está na memória
  // (o app a carrega com a sessão), então "em comum" não é consulta nova.
  // O dono vendo o próprio link não conta — tudo seria "em comum".
  const logado = Boolean(user && user.id);
  const ehDono = logado && Boolean(perfil && perfil.share_id === shareId);
  const indice = useMemo(() => indiceDaEstante(logado ? minhas : []), [logado, minhas]);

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
            <PrateleiraPublica
              obras={obras}
              logado={logado}
              ehDono={ehDono}
              indice={indice}
              importar={importarDoAmigo}
            />
          </>
        )}
      </main>
    </div>
  );
}
