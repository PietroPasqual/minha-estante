import { useEffect, useMemo } from "react";
import { useStore } from "../../store/useStore";
import Card from "../../components/Card";
import Capa from "../../components/Capa";
import { IconeTipo, IconPasta, IconEstrela } from "../../components/Icons";
import { VAZIO, fmtChap, tipoDe, progressoDe, totalLido, tempoRel } from "../../lib/helpers";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import { agruparEmPastas } from "../../lib/pastas";
import { contarFiltros } from "../../lib/filtros";
import { estaArquivada } from "../../lib/arquivo";
import { capTravado } from "../../lib/releitura";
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

// Uma linha do modo compacto.
function LinhaCompacta({ obra }) {
  const mudarCap = useStore((s) => s.mudarCap);
  const reler = useStore((s) => s.reler);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const total =
    obra.last_chapter !== null && obra.last_chapter !== undefined
      ? ` / ${fmtChap(obra.last_chapter)}`
      : "";
  return (
    <div className="lc-row" data-id={obra.id}>
      <span className={`lc-status ${obra.status}`} />
      {/* ---------- aqui dá para favoritar, e não só ver ----------
          "Não tem como dar favorito nesse que fica menor." A ★ existia,
          mas só aparecia quando a obra JÁ era favorita — era um selo, e
          o único jeito de acender ou apagar era sair do compacto.

          Ela mora DENTRO do nome de propósito. No PC a linha é uma
          grade de seis colunas casadas com o cabeçalho (ver o
          `grid-template-columns` da folha), e um sétimo filho
          desalinharia a tabela inteira. O nome, que já era quem
          carregava a ★, vira uma dupla: botão e texto. */}
      <span className="lc-nome">
        <button
          className={`lc-fav ${obra.favorite ? "on" : ""}`}
          onClick={() => toggleFavorito(obra.id)}
          aria-pressed={!!obra.favorite}
          aria-label={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
          title={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
        >
          <IconEstrela className="lc-fav-ico" aria-hidden="true" />
        </button>
        <span className="lc-nome-txt">{obra.name}</span>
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
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        abrirForm(obra);
      }}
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
          aria-label={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
          title="Favoritar"
        >
          <IconEstrela className="tile-fav-ico" aria-hidden="true" />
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
      // mesmo caso do cartão de obra logo acima
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        abrirPasta(serie);
      }}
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
  const filtroTipo = useStore((s) => s.filtroTipo);
  const tagsAtivas = useStore((s) => s.tagsAtivas);
  const notaMin = useStore((s) => s.notaMin);
  const temFiltro = contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca: "" }) > 0;

  // O cálculo saiu daqui para o hook. Enquanto ele morava neste arquivo,
  // quem precisava da lista do lado de fora não tinha como pedi-la — e
  // derivava por conta própria, errado. Ver o cabeçalho do hook.
  const lista = useObrasFiltradas();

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

  // Obras com a mesma coleção (2+) viram uma pilha — regra em lib/pastas.js
  const entradas = useMemo(() => agruparEmPastas(lista), [lista]);

  // O esqueleto agora tem a altura do que vai chegar: sem o modo, três
  // blocos de 128px davam lugar a três cards de 200 e empurravam a
  // página 216px para baixo no momento em que os dados chegam. Ver
  // `Skeleton.jsx`.
  if (carregando) return <Skeleton n={3} modo={viewMode} />;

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
    // ---------- o vazio diz o PRÓXIMO PASSO, e ele é um botão ----------
    // Os textos já eram bons: "Adicione a obra que você está acompanhando
    // agora", "Toque na ★ de qualquer obra". O que faltava era o
    // controle — a frase mandava tocar em algo que não estava ali, e no
    // PC o `+` nem existe (ele é o FAB do celular; no PC o botão mora na
    // barra, que fica acima e fora do campo de visão de quem acabou de
    // ler a frase).
    //
    // Cada estado tem a ação que DESFAZ o que levou até ele: filtro
    // ligado limpa o filtro, arquivo aberto volta à estante, e o resto
    // adiciona obra.
    const filtrando = temFiltro || busca.trim();
    const [titulo, sub] = mostrarArquivadas
      ? VAZIO.arquivo
      : filtrando
        ? VAZIO.busca
        : VAZIO[aba] || VAZIO.todos;

    const acao = mostrarArquivadas
      ? { rotulo: "Voltar à estante", onClick: alternarArquivadas }
      : filtrando
        ? { rotulo: "Limpar os filtros", onClick: limparFiltros }
        : { rotulo: "Adicionar a primeira obra", onClick: () => abrirForm(null) };

    // ---------- a estante nunca usada ganha o cartão editorial ----------
    // É o único momento em que o vazio não é um estado passageiro de uma
    // aba: é a primeira tela que a pessoa vê do produto, e ela decide se
    // a pessoa volta. Aqui o convite vale a altura que ele custa — nos
    // outros casos não, e por isso os outros usam o `Vazio`, que é curto.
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
        titulo={filtrando && !mostrarArquivadas ? "Nenhuma história por aqui." : titulo}
        linha={filtrando && !mostrarArquivadas ? undefined : sub}
        variante={
          mostrarArquivadas
            ? "arquivo"
            : filtrando
              ? "busca"
              : aba === "favoritos"
                ? "favoritos"
                : "status"
        }
        acao={acao}
      />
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
