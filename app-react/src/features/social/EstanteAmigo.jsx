import { useEffect, useMemo, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as social from "../../services/socialService";
import AmigosBar from "../../components/AmigosBar";
import { fmtChap, tipoDe, statusLabel, tempoRel } from "../../lib/helpers";
import { IconeTipo, IconEstrela } from "../../components/Icons";
import Capa from "../../components/Capa";
import MenuAcoes from "../../components/MenuAcoes";
import NomeComSelo from "../../components/NomeComSelo";
import { relacaoCom, podeVerEstante } from "../../lib/relacao";
import { indiceDaEstante } from "../../lib/vinculoCatalogo";
import { combinaComBusca } from "../../lib/filtros";
import { tagsVisiveis } from "../../lib/arquivo";
import Segmentado from "../../components/Segmentado";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

// ---------- Estante de um amigo (somente leitura) ----------
// Reaproveita as classes do card, mas sem nenhum controle de edição.
export default function EstanteAmigo() {
  const {
    amigoAberto,
    fecharEstanteAmigo,
    mostrarToast,
    user,
    importarDoAmigo,
    abrirDenuncia,
    nomes,
    amizades,
    seguindo,
    garantirPerfilDe,
    aparencias,
    garantirAparenciaDe,
    obras: minhasObras,
  } = useCampos(
    "amigoAberto",
    "fecharEstanteAmigo",
    "mostrarToast",
    "user",
    "importarDoAmigo",
    "abrirDenuncia",
    "nomes",
    "amizades",
    "seguindo",
    "garantirPerfilDe",
    "aparencias",
    "garantirAparenciaDe",
    "obras"
  );
  const [obras, setObras] = useState([]);
  // A mesma conferência da aba Em alta: pelo vínculo do catálogo quando
  // há, pelo nome e tipo quando não. Montado uma vez por mudança na MINHA
  // estante, e não por card.
  const indice = useMemo(() => indiceDaEstante(minhasObras), [minhasObras]);

  // ---------- descobrir na estante do amigo ----------
  // A lista vinha inteira, sem busca nem filtro. As duas perguntas de
  // quem visita são "o que a gente tem em comum?" e "o que ele lê que eu
  // ainda não conheço?" — a segunda é a que vira obra nova na estante.
  const [busca, setBusca] = useState("");
  const [recorte, setRecorte] = useState("tudo");
  const emComum = useMemo(() => obras.filter((o) => indice.obraDe(o)), [obras, indice]);
  const mostradas = useMemo(() => {
    const base =
      recorte === "comum"
        ? emComum
        : recorte === "dele"
          ? obras.filter((o) => !indice.obraDe(o))
          : obras;
    return busca.trim() ? base.filter((o) => combinaComBusca(o, busca, tagsVisiveis)) : base;
  }, [obras, emComum, indice, recorte, busca]);
  const [carregando, setCarregando] = useState(true);
  const [curtidas, setCurtidas] = useState({});

  // ---------- esta tela também parou de assumir amizade ----------
  // Ela é alcançável pela AmigosBar e pelo perfil, e o perfil já
  // esconde o botão quando não há estante para ver. Mesmo assim a
  // pergunta é feita aqui de novo: "a outra tela cuida disso" é
  // exatamente o tipo de garantia que some no próximo refactor.
  //
  // E há um motivo de texto, não só de regra: sem isto, uma estante
  // fechada cairia no vazio de baixo e diria "ainda não cadastrou
  // nenhuma obra" — uma frase FALSA sobre outra pessoa.
  const estanteVisivel = (nomes[amigoAberto.id] || {}).estanteVisivel;
  // A mesma leitura por chave do PerfilAmigo, e pela mesma razão. Aqui
  // só a cor e o selo: a vitrine de destaques mora no PERFIL, e repeti-la
  // no alto da lista de obras competiria com as próprias obras.
  const aparencia = aparencias[amigoAberto.id] || {};
  const destaque = estiloDeAcento(aparencia.cor);
  const relacao = relacaoCom(user && user.id, amigoAberto.id, { amizades, seguindo });
  const verEstante = podeVerEstante(relacao, estanteVisivel);

  // Mesma razão do PerfilAmigo: esta tela também é alcançável para quem
  // não é amigo, e sem o perfil ela cai no padrão fechado.
  useEffect(() => {
    garantirPerfilDe(amigoAberto.id);
    garantirAparenciaDe(amigoAberto.id);
  }, [amigoAberto.id, garantirPerfilDe, garantirAparenciaDe]);

  useEffect(() => {
    if (!verEstante) {
      setObras([]);
      setCarregando(false);
      return;
    }
    let vivo = true;
    setCarregando(true);
    social
      .obrasDoAmigo(amigoAberto.id)
      .then(async (o) => {
        if (!vivo) return;
        setObras(o);
        const c = await social.curtidasDe(
          o.map((x) => x.id),
          user.id
        );
        // Segunda checagem: a pessoa pode ter trocado de amigo enquanto
        // ESTA busca (a segunda das duas) ainda estava no ar. Sem isto,
        // `setCurtidas` substituía o mapa inteiro pelo do amigo ANTERIOR
        // por cima do que já estava certo para o amigo novo.
        if (!vivo) return;
        setCurtidas(c);
      })
      .catch(() => mostrarToast("Não foi possível abrir a estante."))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [amigoAberto.id, mostrarToast, user.id, verEstante]);

  const curtir = async (obraId) => {
    const atual = curtidas[obraId] || { n: 0, eu: false };
    // Sempre pela forma de função: o `curtidas` do fechamento é o de
    // quando o botão foi tocado. Espalhá-lo de novo no desfazer apagava
    // as curtidas dadas em outros cards enquanto esta ia e voltava.
    setCurtidas((c) => ({ ...c, [obraId]: { n: atual.n + (atual.eu ? -1 : 1), eu: !atual.eu } }));
    try {
      await social.alternarCurtida(obraId, atual.eu, user.id);
    } catch (e) {
      setCurtidas((c) => ({ ...c, [obraId]: atual }));
      mostrarToast("Não foi possível curtir.");
    }
  };

  return (
    <>
      <AmigosBar />
      {/* A cor fica na barra desta estante, e não na `AmigosBar` acima
          nem no `<body>`: quem visita continua com o app dele. */}
      <div className={`amigos-switcher ${classeDeAcento(aparencia.cor)}`} style={destaque}>
        <button className="con-btn" onClick={fecharEstanteAmigo}>
          ← Voltar
        </button>
        <NomeComSelo
          className="con-nome-caixa"
          classeNome="con-nome"
          nome={`Estante de ${amigoAberto.nome}`}
          titulo={aparencia.titulo || (nomes[amigoAberto.id] || {}).titulo || null}
        />
      </div>

      {carregando ? (
        <div className="loading mono">carregando…</div>
      ) : !verEstante ? (
        <div className="empty">
          <div className="kao">(・_・;)</div>
          <div className="big display">Estante fechada</div>
          <p>{amigoAberto.nome} escolheu quem pode ver o que lê.</p>
        </div>
      ) : obras.length === 0 ? (
        <div className="empty">
          <div className="kao">(・_・;)</div>
          <div className="big display">Estante vazia</div>
          <p>Esse amigo ainda não cadastrou nenhuma obra.</p>
        </div>
      ) : (
        <>
          <div className="amigo-filtros">
            <input
              className="amigo-busca"
              type="search"
              placeholder="Buscar nome, #tag ou pasta…"
              aria-label={`Buscar na estante de ${amigoAberto.nome}`}
              autoComplete="off"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
            <Segmentado
              opcoes={[
                { id: "tudo", rotulo: `Tudo · ${obras.length}` },
                { id: "comum", rotulo: `Em comum · ${emComum.length}` },
                { id: "dele", rotulo: `Só dele · ${obras.length - emComum.length}` },
              ]}
              valor={recorte}
              onChange={setRecorte}
              rotulo="Filtrar a estante do amigo"
            />
          </div>
          {!mostradas.length && <p className="perfil-empty">Nada aqui com esse filtro.</p>}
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
                  {/* No TOPO do card, e não no rodapé: embaixo estão
                    curtir e adicionar, que são o que se faz aqui todo
                    dia. Denunciar não divide vizinhança com eles. */}
                  <MenuAcoes rotulo={`Mais ações em ${o.name}`} className="amigo-card-menu">
                    <button
                      role="menuitem"
                      className="danger"
                      onClick={() => abrirDenuncia({ tipo: "obra", alvoId: o.id, titulo: o.name })}
                    >
                      Denunciar obra
                    </button>
                  </MenuAcoes>
                </div>
                <div className="card-main">
                  <Capa url={o.cover_url} nome={o.name} tipo={o.tipo} />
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

                {/* ---------- a anotação que a pessoa escolheu publicar ----------
                  Quem decide é o dono, obra a obra, na marca ao lado do
                  campo de Anotações. Aqui `o.nota` só CHEGA se a
                  `estante_do_perfil` a deixou sair — o filtro é do banco,
                  não desta tela, e é por isso que não há teste de
                  visibilidade neste JSX: um `if` aqui daria a impressão
                  de que ele protege alguma coisa.

                  Nulo também é o que chega de um banco sem o
                  `notas-no-perfil.sql` rodado: a função antiga não
                  devolve a coluna, e o card simplesmente fica como era. */}
                {o.nota && <p className="card-notes-publica">{o.nota}</p>}

                <div className="card-bottom">
                  <span className="cap-label">{tipoDe(o).unidade.toUpperCase()}</span>
                  <span className="cap-num-static display">{fmtChap(o.chapter)}</span>
                  {o.last_chapter != null && (
                    <span className="cap-total mono">/ {fmtChap(o.last_chapter)}</span>
                  )}
                  <span className="spacer" />
                  <button
                    className={`curtir-chip ${curtidas[o.id]?.eu ? "on" : ""}`}
                    onClick={() => curtir(o.id)}
                    aria-label="Curtir"
                  >
                    {curtidas[o.id]?.eu ? "❤" : "♡"} {curtidas[o.id]?.n || 0}
                  </button>
                  {/* ---------- "＋ Adicionar" só no que ainda não é seu ----------
                    O botão aparecia em toda obra, inclusive na que a
                    pessoa acompanha há dois anos — e tocar nele só
                    rendia o toast de "já está na sua estante". No lugar,
                    onde cada um está: é a comparação que a pessoa veio
                    buscar na estante do amigo. */}
                  {(() => {
                    const minha = indice.obraDe(o);
                    return minha ? (
                      <span className="na-sua-estante mono" title="Já está na sua estante">
                        ✓ você: {tipoDe(minha).unidade} {fmtChap(minha.chapter)}
                      </span>
                    ) : (
                      <button
                        className="con-btn"
                        onClick={() => importarDoAmigo(o, amigoAberto.id)}
                        title="Adicionar à minha estante"
                      >
                        ＋ Adicionar
                      </button>
                    );
                  })()}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
