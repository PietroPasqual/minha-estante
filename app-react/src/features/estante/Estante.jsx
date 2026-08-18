import { useEffect, useMemo } from "react";
import { useStore } from "../../store/useStore";
import Card from "../../components/Card";
import Capa from "../../components/Capa";
import { IconeTipo, IconPasta } from "../../components/Icons";
import { VAZIO, fmtChap, tipoDe, progressoDe, totalLido, tempoRel } from "../../lib/helpers";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import { agruparEmPastas } from "../../lib/pastas";
import {
  caminhoDaPasta,
  filhosDaPasta,
  obrasDaArvore,
  pastaIdDaObra,
} from "../../lib/hierarquiaPastas";
import { estaArquivada } from "../../lib/arquivo";
import { capTravado } from "../../lib/releitura";
import Skeleton from "../../components/Skeleton";
import PublicarPasta from "./PublicarPasta";
import GerenciarPastas from "./GerenciarPastas";
import "./estante.css";

// ---------- o Quadro saiu ----------
// Era o quarto modo, e o único adiado com `lazy` — ele só era baixado
// quando alguém o escolhia. Sem porta que leve até ele, o `import`
// dinâmico saiu também: mantê-lo faria o Rollup continuar emitindo um
// pedaço que ninguém pede.
//
// `Kanban.jsx` e o CSS dele continuam no repositório, como o FeedCard.
// Ver `VIEWS` no uiSlice.js para o porquê e para o caminho de volta.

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
      {/* ---------- as duas colunas que só o PC vê ----------
          Nota e "atualizado em" existem no card e faltavam aqui. Numa
          linha de 1288px sobra vão para elas de sobra, e sem elas a
          tabela não teria por que ser ordenável por nota nem por data —
          que são duas das quatro ordens que o `filtrarObras` já sabe
          fazer.
          Ficam escondidas por CSS abaixo de 1200px (`display: none` na
          regra base): no celular a linha continua sendo status, nome,
          tipo e o contador, exatamente como era.
          Nenhuma das duas puxa dado novo — `rating` e `updated_at` já
          vêm na obra, e é o mesmo `tempoRel` que o card usa. */}
      <span className="lc-nota mono">
        {obra.rating !== null && obra.rating !== undefined ? `★ ${fmtChap(obra.rating)}` : "—"}
      </span>
      <span className="lc-quando mono">{tempoRel(obra.updated_at)}</span>
    </div>
  );
}

// ---------- o cabeçalho da tabela do PC ----------
// A ordenação já existia, num `<select>` no fim da barra de ferramentas.
// Numa tabela ela mora no cabeçalho da coluna, que é onde a pessoa
// procura — e os dois continuam valendo ao mesmo tempo, porque ambos
// escrevem no mesmo `ordem` da loja. Mexer aqui move o select, e vice
// versa.
//
// As quatro ordens são as que o `lib/filtros.js` já implementa. Uma
// delas, `nota`, nunca teve como ser escolhida: o select oferece só
// recent, behind e az. A coluna de Nota é a primeira porta para ela.
//
// Não é `<table>`, então também não é `aria-sort`: são botões de
// alternância, e o que o leitor de tela anuncia é `aria-pressed`.
// O elemento inteiro é escondido abaixo de 1200px pelo CSS.
function CabecalhoCompacto() {
  const ordem = useStore((s) => s.ordem);
  const setOrdem = useStore((s) => s.setOrdem);

  const coluna = (chave, rotulo) => (
    <button
      type="button"
      className={`lc-ord ${ordem === chave ? "ativo" : ""}`}
      aria-pressed={ordem === chave}
      onClick={() => setOrdem(chave)}
    >
      {rotulo}
    </button>
  );

  return (
    <div className="lc-head">
      <span />
      {coluna("az", "Nome")}
      <span className="lc-head-fixo">Tipo</span>
      {coluna("behind", "Progresso")}
      {coluna("nota", "Nota")}
      {coluna("recent", "Atualizado")}
    </div>
  );
}

// Um tile do modo grade.
function Tile({ obra }) {
  // seletores separados: as ações são referências fixas, então o tile
  // não é redesenhado por mudanças de estado que não são dele
  const abrirForm = useStore((s) => s.abrirForm);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const registrarCapaQuebrada = useStore((s) => s.registrarCapaQuebrada);
  const confirmarCapaFuncionando = useStore((s) => s.confirmarCapaFuncionando);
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
        <Capa
          url={obra.cover_url}
          nome={obra.name}
          alt=""
          baseClass="tile-cover"
          placeholderClassName="tile-ph display"
          onFalha={(url) => registrarCapaQuebrada(obra.id, url)}
          onCarregou={(url) => confirmarCapaFuncionando(obra.id, url)}
        />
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
  const registrarCapaQuebrada = useStore((s) => s.registrarCapaQuebrada);
  const confirmarCapaFuncionando = useStore((s) => s.confirmarCapaFuncionando);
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
        {membros.slice(0, 3).map((m) => (
          <Capa
            key={m.id}
            url={m.cover_url}
            nome={m.name}
            alt=""
            baseClass="mini-cover"
            placeholderClassName="display"
            onFalha={(url) => registrarCapaQuebrada(m.id, url)}
            onCarregou={(url) => confirmarCapaFuncionando(m.id, url)}
          />
        ))}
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

function PastaHierarquica({ pasta, membros, quantidadeSubpastas }) {
  const abrir = useStore((s) => s.abrirPastaHierarquica);
  const lido = totalLido(membros);
  return (
    <div
      className="pasta pasta-hierarquica"
      role="button"
      tabIndex={0}
      onClick={() => abrir(pasta.id)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && abrir(pasta.id)}
      aria-label={`Abrir pasta ${pasta.nome} com ${membros.length} obras e ${quantidadeSubpastas} subpastas`}
    >
      <div className="pasta-covers pasta-icone-grande" aria-hidden="true">
        <IconPasta />
      </div>
      <div className="pasta-info">
        <span className="pasta-badge"><IconPasta /> Pasta</span>
        <h3 className="card-title display">{pasta.nome}</h3>
        <div className="pasta-meta mono">
          {membros.length} {membros.length === 1 ? "obra" : "obras"}
          {quantidadeSubpastas ? ` · ${quantidadeSubpastas} subpasta${quantidadeSubpastas === 1 ? "" : "s"}` : ""}
          {lido ? ` · ${lido}` : ""}
        </div>
      </div>
    </div>
  );
}

function EstanteHierarquica({ lista, viewMode, confirmarId, novidades, selecionadas }) {
  const pastas = useStore((s) => s.pastasHierarquicas);
  const pastaAtualId = useStore((s) => s.pastaAtualId);
  const abrir = useStore((s) => s.abrirPastaHierarquica);
  const voltar = useStore((s) => s.voltarPastaHierarquica);
  const abrirGerenciador = useStore((s) => s.abrirGerenciadorPastas);
  const gerenciadorAberto = useStore((s) => s.gerenciarPastasAberto);
  const caminho = useMemo(() => caminhoDaPasta(pastas, pastaAtualId), [pastas, pastaAtualId]);
  const atual = caminho.at(-1) || null;
  const filhas = useMemo(() => filhosDaPasta(pastas, pastaAtualId), [pastas, pastaAtualId]);
  const obrasDiretas = lista.filter(
    (obra) => (pastaIdDaObra(obra, pastas) || null) === (pastaAtualId || null)
  );
  const pastasComConteudo = filhas.map((pasta) => ({
    pasta,
    membros: obrasDaArvore(lista, pastas, pasta.id),
    quantidadeSubpastas: filhosDaPasta(pastas, pasta.id).length,
  }));

  const cabecalho = (
    <>
      <div className="pasta-header pasta-header-hierarquica">
        {pastaAtualId && <button className="btn-voltar" onClick={voltar}>← Voltar</button>}
        <nav className="pasta-caminho" aria-label="Caminho da pasta">
          <button type="button" onClick={() => abrir(null)}>Biblioteca</button>
          {caminho.map((pasta) => (
            <span key={pasta.id}>
              <span aria-hidden="true">/</span>
              <button type="button" onClick={() => abrir(pasta.id)} aria-current={pasta.id === pastaAtualId ? "page" : undefined}>
                {pasta.nome}
              </button>
            </span>
          ))}
        </nav>
        <span className="pasta-count pasta-contagem-nivel mono">{obrasDiretas.length} obras neste nível</span>
        <button type="button" className="btn-ghost pasta-gerenciar" onClick={abrirGerenciador}>Gerenciar pastas</button>
      </div>
      {atual?.origem_serie && <PublicarPasta nome={atual.origem_serie} />}
    </>
  );

  const pastasRenderizadas = pastasComConteudo.map(({ pasta, membros, quantidadeSubpastas }) => (
    <PastaHierarquica
      pasta={pasta}
      membros={membros}
      quantidadeSubpastas={quantidadeSubpastas}
      key={pasta.id}
    />
  ));

  let conteudo;
  if (viewMode === "grade") {
    conteudo = (
      <div className="grade" id="lista-obras" role="tabpanel">
        {pastasRenderizadas}
        {obrasDiretas.map((obra) => <Tile obra={obra} key={obra.id} />)}
      </div>
    );
  } else if (viewMode === "compacto") {
    conteudo = (
      <>
        {!!pastasRenderizadas.length && <div className="pastas-no-nivel">{pastasRenderizadas}</div>}
        <div className="lista-compacta" id="lista-obras" role="tabpanel">
          <CabecalhoCompacto />
          {obrasDiretas.map((obra) => <LinhaCompacta obra={obra} key={obra.id} />)}
        </div>
      </>
    );
  } else {
    conteudo = (
      <motion.div className="cards" layout id="lista-obras" role="tabpanel">
        {pastasComConteudo.map(({ pasta, membros, quantidadeSubpastas }) => (
          <motion.div layout key={pasta.id}>
            <PastaHierarquica pasta={pasta} membros={membros} quantidadeSubpastas={quantidadeSubpastas} />
          </motion.div>
        ))}
        {obrasDiretas.map((obra) => (
          <motion.div layout key={obra.id}>
            <Card
              obra={obra}
              confirmando={confirmarId === obra.id}
              novos={novidades[obra.id] || 0}
              selecionada={selecionadas.includes(obra.id)}
            />
          </motion.div>
        ))}
      </motion.div>
    );
  }

  return (
    <>
      {cabecalho}
      {!pastasComConteudo.length && !obrasDiretas.length ? (
        <div className="empty pasta-nivel-vazio">
          <div className="kao">📁</div>
          <div className="big display">Pasta vazia</div>
          <p>Crie uma subpasta ou mova obras para este local.</p>
          <button type="button" className="btn-primary" onClick={abrirGerenciador}>Criar pasta</button>
        </div>
      ) : conteudo}
      {gerenciadorAberto && <GerenciarPastas />}
    </>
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
  const user = useStore((s) => s.user);
  const pastasStatus = useStore((s) => s.pastasStatus);
  const pastas = useStore((s) => s.pastasHierarquicas);
  const pastaAtualId = useStore((s) => s.pastaAtualId);
  const carregarPastas = useStore((s) => s.carregarPastas);
  const abrirPastaHierarquica = useStore((s) => s.abrirPastaHierarquica);
  const fecharGerenciadorPastas = useStore((s) => s.fecharGerenciadorPastas);

  useEffect(() => {
    if (user?.id && pastasStatus === "inicial") carregarPastas();
  }, [user?.id, pastasStatus, carregarPastas]);

  useEffect(() => {
    if (pastasStatus === "disponivel" && pastaAtualId && !pastas.some((p) => p.id === pastaAtualId)) {
      abrirPastaHierarquica(null);
    }
  }, [pastasStatus, pastaAtualId, pastas, abrirPastaHierarquica]);

  useEffect(() => () => fecharGerenciadorPastas(), [fecharGerenciadorPastas]);

  // O cálculo saiu daqui para o hook. Enquanto ele morava neste arquivo,
  // quem precisava da lista do lado de fora não tinha como pedi-la — e
  // derivava por conta própria, errado. Ver o cabeçalho do hook.
  const lista = useObrasFiltradas();

  // Obras com a mesma coleção (2+) viram uma pilha — regra em lib/pastas.js
  const entradas = useMemo(() => agruparEmPastas(lista), [lista]);

  if (carregando) return <Skeleton n={3} />;

  if (pastasStatus === "disponivel") {
    return (
      <EstanteHierarquica
        lista={lista}
        viewMode={viewMode}
        confirmarId={confirmarId}
        novidades={novidades}
        selecionadas={selecionadas}
      />
    );
  }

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
        <CabecalhoCompacto />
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
