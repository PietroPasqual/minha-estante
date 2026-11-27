import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { adiar } from "../../lib/adiado";
import { useStore } from "../../store/useStore";
import Card from "../../components/Card";
import Capa from "../../components/Capa";
import { IconPasta, IconEstrela } from "../../components/Icons";
import { fmtChap, tipoDe, progressoDe, totalLido } from "../../lib/helpers";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import { agruparEmPastas, obrasDaPasta, nomesDasPastas } from "../../lib/pastas";
import { contarFiltros } from "../../lib/filtros";
import { focarAbaAposMudanca } from "../../lib/foco-estante";
import { capTravado } from "../../lib/releitura";
import { descreverEstanteVazia } from "../../lib/estado-estante-vazia";
import { esquecerOrdem } from "../../lib/ordem-estavel";
import Skeleton from "../../components/Skeleton";
import EstadoEstanteVazia from "../../components/EstadoEstanteVazia";
import CardEditorial from "../../components/CardEditorial";
import PublicarPasta from "./PublicarPasta";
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

const Compacto = lazy(() => adiar(() => import("./Compacto")));
// Só existe com uma pasta aberta: fora da entrada, como o Compacto
// (o orçamento estourou por 0,0 kB com ele dentro).
const ExcluirPasta = lazy(() => adiar(() => import("./ExcluirPasta")));

// ---------- a cor da lombada é a da MÍDIA ----------
// Cada tipo recebe um dos oito marcos da sequência, sempre o mesmo. Assim
// a cor diz o que é a obra antes de o nome ser lido, e a nota não entra.
// Os marcos já são escolhidos para ler sobre a superfície (ver index.css).
const LOMBADA = {
  manga: "var(--marco-1)",
  serie: "var(--marco-5)",
  dorama: "var(--marco-8)",
  anime: "var(--marco-7)",
  filme: "var(--marco-3)",
  livro: "var(--marco-4)",
};

// Um tile do modo grade.
function Tile({ obra, indice = 0 }) {
  // seletores separados: as ações são referências fixas, então o tile
  // não é redesenhado por mudanças de estado que não são dele
  const abrirForm = useStore((s) => s.abrirForm);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const mudarCap = useStore((s) => s.mudarCap);
  // ---------- a seleção também vale na grade ----------
  // Só o card do modo Lista ouvia a seleção: com "Selecionar" ligado na
  // grade, tocar num tile abria o formulário e a barra ficava parada.
  // Com a seleção ativa, tocar MARCA, como no card.
  const modoSelecao = useStore((s) => s.selecionadas.length > 0);
  const selecionada = useStore((s) => s.selecionadas.includes(obra.id));
  const alternarSelecao = useStore((s) => s.alternarSelecao);
  const tocar = () => (modoSelecao ? alternarSelecao(obra.id) : abrirForm(obra));
  const registrarCapaQuebrada = useStore((s) => s.registrarCapaQuebrada);
  const confirmarCapaFuncionando = useStore((s) => s.confirmarCapaFuncionando);
  const pct = progressoDe(obra);

  // `div` e não `article`: o elemento se comporta como botão (tabIndex,
  // Enter/Espaço, aria-label) e `article` é conteúdo, não controle — um
  // leitor de tela anunciava "artigo" e "botão" ao mesmo tempo.
  return (
    <div
      className={`tile st-${obra.status} ${selecionada ? "selecionada" : ""}`}
      // a cor da lombada é a da MÍDIA (ver LOMBADA), não a da nota
      style={{
        "--lombada": LOMBADA[obra.tipo] || LOMBADA.manga,
        // a entrada escalonada: as primeiras doze capas sobem em sequência
        "--i": Math.min(indice, 12),
      }}
      aria-pressed={modoSelecao ? selecionada : undefined}
      data-id={obra.id}
      role="button"
      tabIndex={0}
      onClick={tocar}
      // ---------- o Espaço abria E rolava a página ----------
      // Num `div[role=button]` o Espaço continua sendo o Espaço: o
      // navegador rola a página um tela para baixo. Quem abre uma obra
      // pelo teclado abria a obra e perdia o lugar na estante ao mesmo
      // tempo — e ao fechar o formulário voltava para outro ponto da
      // lista. Um `<button>` de verdade não faz isso, e é justamente o
      // que este elemento não pode ser (ele tem botões dentro).
      //
      // O `SpoilerBlur` e o `Escolha` já chamavam `preventDefault` no
      // mesmo lugar; eram estes dois que tinham ficado para trás.
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        tocar();
      }}
      aria-label={`Editar ${obra.name}`}
    >
      <div className="tile-capa-wrap">
        <Capa
          url={obra.cover_url}
          nome={obra.name}
          tipo={obra.tipo}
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
            const tile = e.currentTarget.closest(".tile");
            toggleFavorito(obra.id);
            focarAbaAposMudanca(obra.id, tile);
          }}
          aria-pressed={!!obra.favorite}
          aria-label={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
          title="Favoritar"
        >
          <IconEstrela className="tile-fav-ico" aria-hidden="true" />
        </button>
        {/* ---------- +1 sem abrir nada ----------
            Na grade, avançar um capítulo era abrir o formulário inteiro.
            O botão mora no canto de baixo da capa, longe da ★ de cima, e
            some na obra finalizada pela mesma trava do card. */}
        {!capTravado(obra) && (
          <button
            className="tile-mais"
            onClick={(e) => {
              e.stopPropagation();
              mudarCap(obra.id, 1);
            }}
            aria-label={`Mais um ${tipoDe(obra).unidadeLonga.toLowerCase()} em ${obra.name}`}
          >
            +1
          </button>
        )}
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

// ---------- a entrada das capas acontece UMA vez por sessão ----------
// As capas deslizam para a tábua ao abrir a estante. Filtrar, trocar de
// aba ou voltar do formulário remonta a grade, e aí não há mais entrada:
// a animação é da abertura, não de cada mudança de tela.
let entradaFeita = false;

function Grade({ entradas, aba }) {
  const [entrando] = useState(() => {
    const animar = !entradaFeita;
    entradaFeita = true;
    return animar;
  });
  return (
    <div
      className={`grade${entrando ? " entrando" : ""}`}
      id="lista-obras"
      role="tabpanel"
      aria-labelledby={`aba-${aba}`}
    >
      {entradas.map((e, i) =>
        e.tipo === "pasta" ? (
          <Pasta serie={e.serie} membros={e.membros} key={"p" + e.serie} />
        ) : (
          <Tile obra={e.it} indice={i} key={e.it.id} />
        )
      )}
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
      // mesmo caso do cartão de obra logo acima
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        abrirPasta(serie);
      }}
      aria-label={`Abrir pasta ${serie} com ${membros.length} obras`}
    >
      <div className="pasta-covers">
        {!membros.length && (
          <span className="pasta-vazia-icone" aria-hidden="true">
            <IconPasta />
          </span>
        )}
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
        {/* ---------- as obras que o leque não mostra ----------
            A pilha desenha no máximo três capas, e a pasta do dono tinha
            seis: o cartão dizia "6 obras" e mostrava três, sem nada que
            ligasse os dois números. O selo é `aria-hidden` porque a
            contagem já está no texto abaixo e no `aria-label` do cartão —
            repeti-la faria o leitor de tela ouvir "mais 3" solto. */}
        {membros.length > 3 && (
          <span className="pasta-mais mono" aria-hidden="true">
            +{membros.length - 3}
          </span>
        )}
      </div>
      <div className="pasta-info">
        <span className="pasta-badge">
          <IconPasta /> Pasta
        </span>
        <h3 className="card-title display">{serie}</h3>
        <div className="pasta-meta mono">
          {membros.length} obras{lido ? ` · ${lido}` : ""}
          {/* ---------- a dica cabe na linha, e na grade não cabia ----------
              Na coluna da grade "· toque para abrir" empurrava a contagem
              para duas ou três linhas ("toque para" numa, "abrir" na
              outra), e ela é justamente a parte dispensável: o cartão
              inteiro é o alvo, tem cursor de mão e já se anuncia como
              "Abrir pasta …". Some por CSS na grade e continua na lista,
              onde a linha é larga e sobra espaço. */}
          <span className="pasta-dica"> · toque para abrir</span>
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
  const colecoes = useStore((s) => s.colecoes);
  const carregarPastas = useStore((s) => s.carregarPastas);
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
  // Só para o estado vazio: qual é a saída daquele vazio. São
  // referências fixas (as ações) e valores rasos (os filtros), então
  // assiná-los não redesenha a lista por nada.
  const abrirForm = useStore((s) => s.abrirForm);
  const limparFiltros = useStore((s) => s.limparFiltros);
  const alternarArquivadas = useStore((s) => s.alternarArquivadas);
  const setAba = useStore((s) => s.setAba);
  const filtroTipo = useStore((s) => s.filtroTipo);
  const tagsAtivas = useStore((s) => s.tagsAtivas);
  const notaMin = useStore((s) => s.notaMin);
  const temFiltro = contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca: "" }) > 0;

  // O cálculo saiu daqui para o hook. Enquanto ele morava neste arquivo,
  // quem precisava da lista do lado de fora não tinha como pedi-la — e
  // derivava por conta própria, errado. Ver o cabeçalho do hook.
  const lista = useObrasFiltradas();
  useEffect(() => {
    if (!carregando) carregarPastas();
  }, [carregando, obras, carregarPastas]);

  // ---------- sair da estante devolve a ordem de verdade ----------
  // Enquanto você está aqui, a lista não se reordena embaixo do dedo
  // (`lib/ordem-estavel.js`). O preço disso é a ordem congelada nunca
  // se atualizar sozinha, e a fronteira natural para descongelar é
  // esta: ir ao Social, ao Perfil ou ao Em alta desmonta a estante, e
  // voltar traz o que você leu no topo.
  //
  // No desmonte, e não na montagem: limpar ao montar apagaria o retrato
  // que a primeira renderização acabou de tirar — o `useEffect` roda
  // DEPOIS do desenho.
  useEffect(() => esquecerOrdem, []);

  const entradas = useMemo(
    () =>
      agruparEmPastas(
        lista,
        nomesDasPastas(obras, colecoes),
        aba === "todos" && !mostrarArquivadas && !temFiltro && !busca.trim()
      ),
    [lista, obras, colecoes, aba, mostrarArquivadas, temFiltro, busca]
  );

  // O esqueleto agora tem a altura do que vai chegar: sem o modo, três
  // blocos de 128px davam lugar a três cards de 200 e empurravam a
  // página 216px para baixo no momento em que os dados chegam. Ver
  // `Skeleton.jsx`.
  if (carregando) return <Skeleton n={3} modo={viewMode} />;

  // dentro de uma pasta: só as obras dela — e obedecendo o arquivo, que
  // a lista de fora respeita. Sem isto, abrir uma pasta era o jeito de
  // ver obra arquivada sem pedir para ver o arquivo.
  if (pastaAberta) {
    const membros = obrasDaPasta(obras, pastaAberta, mostrarArquivadas);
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
          {/* `key`: a confirmação aberta numa pasta não pode sobreviver à
              troca para outra — ela abriria pronta para excluir a pasta
              que a pessoa nem pediu (revisão do PR #348). Excluída, a tela
              volta para a estante e o foco vai para a aba, como em
              `focarAbaAposMudanca`. */}
          <Suspense fallback={null}>
            <ExcluirPasta
              key={pastaAberta}
              nome={pastaAberta}
              aoExcluir={() =>
                setTimeout(() => {
                  if (document.activeElement === document.body)
                    document.getElementById(`aba-${useStore.getState().aba}`)?.focus();
                }, 0)
              }
            />
          </Suspense>
        </div>
        <PublicarPasta nome={pastaAberta} />
        {!membros.length && (
          <EstadoEstanteVazia
            className="estante-vazia"
            titulo={
              mostrarArquivadas ? "Nenhuma obra arquivada nesta pasta" : "Esta pasta está vazia"
            }
            linha={
              mostrarArquivadas
                ? "As obras arquivadas desta pasta aparecerão aqui."
                : "Adicione uma obra e escolha esta pasta."
            }
            etiqueta={pastaAberta}
            variante="status"
            acao={
              mostrarArquivadas
                ? undefined
                : { rotulo: "Adicionar obra", onClick: () => abrirForm({ serie: pastaAberta }) }
            }
          />
        )}
        <div className="cards">
          {membros.map((o) => (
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

  if (!entradas.length) {
    const filtrando = Boolean(temFiltro || busca.trim());
    const vazio = descreverEstanteVazia({ obras, aba, filtrando, mostrarArquivadas });
    const focarAba = (alvo) => document.getElementById(`aba-${alvo}`)?.focus();
    const verTodas = () => {
      setAba("todos");
      focarAba("todos");
    };
    const acoes = {
      limpar: {
        rotulo: "Limpar os filtros",
        onClick: () => {
          limparFiltros();
          focarAba(aba);
        },
      },
      adicionar: { rotulo: "Adicionar a primeira obra", onClick: () => abrirForm(null) },
      todos: { rotulo: "Ver todas as obras", onClick: verTodas },
      estante: {
        rotulo: "Voltar à estante",
        onClick: () => {
          alternarArquivadas();
          verTodas();
        },
      },
      arquivo: {
        rotulo: "Ver obras arquivadas",
        onClick: () => {
          alternarArquivadas();
          verTodas();
        },
      },
    };
    const acao = acoes[vazio.acao];

    // ---------- a estante nunca usada ganha o cartão editorial ----------
    // É o único momento em que o vazio não é um estado passageiro de uma
    // aba: é a primeira tela que a pessoa vê do produto, e ela decide se
    // a pessoa volta. Aqui o convite vale a altura que ele custa — nos
    // outros casos não, e por isso os outros usam o estado vazio compacto.
    const nuncaUsada = !obras.length && !mostrarArquivadas && !filtrando;
    if (nuncaUsada)
      return (
        <CardEditorial
          className="estante-convite"
          titulo="Sua estante começa aqui"
          linha="Mangá, manhwa, anime, série, dorama, filme ou livro — o Estanty guarda o capítulo, o episódio e a página de cada um."
          acao={acao}
        />
      );

    return (
      <EstadoEstanteVazia
        className="estante-vazia"
        titulo={vazio.titulo}
        linha={vazio.linha}
        variante={vazio.variante}
        acao={acao}
      />
    );
  }

  if (viewMode === "grade") {
    return <Grade entradas={entradas} aba={aba} />;
  }
  if (viewMode === "compacto") {
    const pastasVazias = entradas.filter((e) => e.tipo === "pasta" && !e.membros.length);
    return (
      <>
        {/* Só existe quando há pasta vazia: o `.cards` carrega o respiro
            do `+` no celular, e vazio ele abria um vão acima da lista. */}
        {pastasVazias.length > 0 && (
          <div className="cards pastas-vazias">
            {pastasVazias.map((e) => (
              <Pasta serie={e.serie} membros={e.membros} key={e.serie} />
            ))}
          </div>
        )}
        <Suspense fallback={<Skeleton n={3} modo="compacto" />}>
          <Compacto obras={lista} aba={aba} />
        </Suspense>
      </>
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
