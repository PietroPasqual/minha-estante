import { lazy, Suspense, useMemo } from "react";
import { useStore } from "../../store/useStore";
import Card from "../../components/Card";
import { IconeTipo, IconPasta } from "../../components/Icons";
import { VAZIO, fmtChap, tipoDe, progressoDe, totalLido } from "../../lib/helpers";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import { agruparEmPastas } from "../../lib/pastas";
import { estaArquivada } from "../../lib/arquivo";
import { capTravado } from "../../lib/releitura";
import Skeleton from "../../components/Skeleton";
import PublicarPasta from "./PublicarPasta";

// o quadro só é baixado quando a pessoa escolhe essa visualização
const Kanban = lazy(() => import("./Kanban"));

import { motion, AnimatePresence } from "motion/react";

// Uma linha do modo compacto.
function LinhaCompacta({ obra }) {
  const mudarCap = useStore((s) => s.mudarCap);
  const reler = useStore((s) => s.reler);
  const total =
    obra.last_chapter !== null && obra.last_chapter !== undefined
      ? ` / ${fmtChap(obra.last_chapter)}`
      : "";
  return (
    <div className="lc-row" data-id={obra.id}>
      <span className={`lc-status ${obra.status}`} />
      <span className="lc-nome">
        {obra.favorite && <span className="lc-fav">★</span>}
        {obra.name}
      </span>
      <span className="lc-tipo">
        <IconeTipo tipo={obra.tipo} />
      </span>
      {/* Obra finalizada trava o capítulo aqui também. O store já recusa
          a mudança, mas botão que não faz nada é pior que botão que não
          existe: some, e no lugar entra o ↺ que leva ao mesmo Reler do
          card. Ver lib/releitura.js. */}
      <span className="lc-cap">
        {capTravado(obra) ? (
          <>
            <span className="lc-num">
              {fmtChap(obra.chapter)}
              {total}
            </span>
            <button
              className="lc-btn"
              onClick={() => reler(obra.id)}
              aria-label={`${tipoDe(obra).reVerbo} ${obra.name}`}
              title={tipoDe(obra).reVerbo}
            >
              ↺
            </button>
          </>
        ) : (
          <>
            <button className="lc-btn" onClick={() => mudarCap(obra.id, -1)} aria-label="Diminuir">
              −
            </button>
            <span className="lc-num">
              {fmtChap(obra.chapter)}
              {total}
            </span>
            <button className="lc-btn" onClick={() => mudarCap(obra.id, +1)} aria-label="Aumentar">
              +
            </button>
          </>
        )}
      </span>
    </div>
  );
}

// Um tile do modo grade.
function Tile({ obra }) {
  // seletores separados: as ações são referências fixas, então o tile
  // não é redesenhado por mudanças de estado que não são dele
  const abrirForm = useStore((s) => s.abrirForm);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const inicial = ((obra.name || "?").trim()[0] || "?").toUpperCase();
  const pct = progressoDe(obra);

  // `div` e não `article`: o elemento se comporta como botão (tabIndex,
  // Enter/Espaço, aria-label) e `article` é conteúdo, não controle — um
  // leitor de tela anunciava "artigo" e "botão" ao mesmo tempo.
  return (
    <div
      className={`tile st-${obra.status}`}
      data-id={obra.id}
      role="button"
      tabIndex={0}
      onClick={() => abrirForm(obra)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && abrirForm(obra)}
      aria-label={`Editar ${obra.name}`}
    >
      <div className="tile-capa-wrap">
        {obra.cover_url ? (
          <img className="tile-cover" src={obra.cover_url} alt="" loading="lazy" decoding="async" />
        ) : (
          <div className="tile-cover tile-ph display">{inicial}</div>
        )}
        <button
          className={`tile-fav ${obra.favorite ? "on" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorito(obra.id);
          }}
          aria-pressed={!!obra.favorite}
          title="Favoritar"
        >
          {obra.favorite ? "★" : "☆"}
        </button>
        {pct !== null && (
          <div className="tile-prog">
            <div style={{ width: `${pct}%` }} className={pct >= 100 ? "done" : ""} />
          </div>
        )}
      </div>
      <div className="tile-nome display" title={obra.name}>
        {obra.name}
      </div>
      <div className="tile-cap mono">
        {tipoDe(obra).unidade} {fmtChap(obra.chapter)}
        {obra.last_chapter ? ` / ${fmtChap(obra.last_chapter)}` : ""}
      </div>
    </div>
  );
}

// Pilha de obras da mesma coleção.
function Pasta({ serie, membros }) {
  const abrirPasta = useStore((s) => s.abrirPasta);
  // Separado por unidade: uma pasta com o mangá e o anime da mesma obra
  // mostrava a soma dos dois rotulada "cap.", e o card logo abaixo dizia
  // "EP." — o mesmo número com dois nomes.
  const lido = totalLido(membros);
  // idem ao tile: comporta-se como botão, então não é `article`
  return (
    <div
      className="pasta"
      role="button"
      tabIndex={0}
      onClick={() => abrirPasta(serie)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && abrirPasta(serie)}
      aria-label={`Abrir pasta ${serie} com ${membros.length} obras`}
    >
      <div className="pasta-covers">
        {membros.slice(0, 3).map((m) =>
          m.cover_url ? (
            <img className="mini-cover" src={m.cover_url} alt="" key={m.id} loading="lazy" />
          ) : (
            <div className="mini-cover display" key={m.id}>
              {((m.name || "?").trim()[0] || "?").toUpperCase()}
            </div>
          )
        )}
      </div>
      <div className="pasta-info">
        <span className="pasta-badge">
          <IconPasta /> Pasta
        </span>
        <h3 className="card-title display">{serie}</h3>
        <div className="pasta-meta mono">
          {membros.length} obras{lido ? ` · ${lido}` : ""} · toque para abrir
        </div>
      </div>
    </div>
  );
}

// ---------- Lista principal ----------
export default function Estante() {
  // Um seletor por campo: assinar o estado inteiro fazia a lista toda
  // ser redesenhada a cada toast ou a cada passo do "conferir novidades".
  const obras = useStore((s) => s.obras);
  const aba = useStore((s) => s.aba);
  const busca = useStore((s) => s.busca);
  const viewMode = useStore((s) => s.viewMode);
  const carregando = useStore((s) => s.carregando);
  const pastaAberta = useStore((s) => s.pastaAberta);
  const fecharPasta = useStore((s) => s.fecharPasta);
  const confirmarId = useStore((s) => s.confirmarId);
  const novidades = useStore((s) => s.novidades);
  const mostrarArquivadas = useStore((s) => s.mostrarArquivadas);
  const selecionadas = useStore((s) => s.selecionadas);

  // O cálculo saiu daqui para o hook. Enquanto ele morava neste arquivo,
  // quem precisava da lista do lado de fora não tinha como pedi-la — e
  // derivava por conta própria, errado. Ver o cabeçalho do hook.
  const lista = useObrasFiltradas();

  // Obras com a mesma coleção (2+) viram uma pilha — regra em lib/pastas.js
  const entradas = useMemo(() => agruparEmPastas(lista), [lista]);

  if (carregando) return <Skeleton n={3} />;

  // dentro de uma pasta: só as obras dela — e obedecendo o arquivo, que
  // a lista de fora respeita. Sem isto, abrir uma pasta era o jeito de
  // ver obra arquivada sem pedir para ver o arquivo.
  if (pastaAberta) {
    const membros = obras.filter(
      (o) => o.serie === pastaAberta && (mostrarArquivadas ? estaArquivada(o) : !estaArquivada(o))
    );
    return (
      <>
        <div className="pasta-header">
          <button className="btn-voltar" onClick={fecharPasta}>
            ← Voltar
          </button>
          <span className="pasta-title display">
            <IconPasta /> {pastaAberta}
          </span>
          <span className="pasta-count mono">{membros.length} obras</span>
        </div>
        <PublicarPasta nome={pastaAberta} />
        <div className="cards">
          {[...membros]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((o) => (
              <Card
                obra={o}
                confirmando={confirmarId === o.id}
                novos={novidades[o.id] || 0}
                selecionada={selecionadas.includes(o.id)}
                key={o.id}
              />
            ))}
        </div>
      </>
    );
  }

  if (!lista.length) {
    const [titulo, sub, kao] = mostrarArquivadas
      ? VAZIO.arquivo
      : busca.trim()
        ? VAZIO.busca
        : VAZIO[aba] || VAZIO.todos;
    return (
      <div className="empty">
        <div className="kao">{kao}</div>
        <div className="big display">{titulo}</div>
        <p>{sub}</p>
      </div>
    );
  }

  if (viewMode === "kanban") {
    return (
      <Suspense fallback={<Skeleton n={2} />}>
        {/* A lista vai por PROP, e não pelo store: o quadro é o único
            modo de visualização que buscava as obras sozinho, e era por
            isso que o filtro não chegava nele. Recebendo daqui, ele
            desenha exatamente o que os outros três modos desenham. */}
        <Kanban obras={lista} />
      </Suspense>
    );
  }

  if (viewMode === "grade") {
    return (
      <div className="grade" id="lista-obras" role="tabpanel" aria-labelledby={`aba-${aba}`}>
        {entradas.map((e) =>
          e.tipo === "pasta" ? (
            <Pasta serie={e.serie} membros={e.membros} key={"p" + e.serie} />
          ) : (
            <Tile obra={e.it} key={e.it.id} />
          )
        )}
      </div>
    );
  }
  if (viewMode === "compacto") {
    return (
      <div
        className="lista-compacta"
        id="lista-obras"
        role="tabpanel"
        aria-labelledby={`aba-${aba}`}
      >
        {lista.map((o) => (
          <LinhaCompacta obra={o} key={o.id} />
        ))}
      </div>
    );
  }
  return (
    <motion.div
      className="cards"
      layout
      id="lista-obras"
      role="tabpanel"
      aria-labelledby={`aba-${aba}`}
    >
      <AnimatePresence mode="popLayout">
        {entradas.map((e) => (
          <motion.div
            key={e.tipo === "pasta" ? "p" + e.serie : e.it.id}
            layout
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
          >
            {e.tipo === "pasta" ? (
              <Pasta serie={e.serie} membros={e.membros} />
            ) : (
              <Card
                obra={e.it}
                confirmando={confirmarId === e.it.id}
                novos={novidades[e.it.id] || 0}
                selecionada={selecionadas.includes(e.it.id)}
              />
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}
