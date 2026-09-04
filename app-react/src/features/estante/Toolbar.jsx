import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useTeclasDeMenu } from "../../hooks/useTeclasDeMenu";
import { useCampos } from "../../store/useCampos";
import { contarFiltros } from "../../lib/filtros";
import Segmentado from "../../components/Segmentado";
import {
  IconGrafico,
  IconDado,
  IconMarcar,
  IconCaixa,
  IconEnviar,
  IconEtiqueta,
  IconGrade,
  IconOrdenar,
  IconLivroFechado,
} from "../../components/Icons";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import "./estante.css";

// ---------- os filtros só são baixados quando alguém os abre ----------
// A camada traz junto o `Camada`, o `CabecalhoSecao`, a lista de tipos e
// a de tags. A barra está na tela em toda visita à estante; a camada, na
// minoria delas. É a mesma decisão do `HomePage` com o Social e o Perfil.
const FiltrosCamada = lazy(() => import("./FiltrosCamada"));

// ---------- Busca, filtros e contagem ----------
// A barra tinha 8 controles lado a lado e virava três linhas embaralhadas
// no celular. Ficaram à mão os do dia a dia (visualização, tipo e
// ordenação); o resto foi para um menu "⋯ Mais".
//
// ---------- e por que o "⋯ Mais" não existe no PC ----------
// Ele existe no DOM em qualquer largura; quem o segura fora do PC é
// `display: none` no `.subbar .menu-wrap`, dentro do bloco de 1200px do
// index.css — o mesmo piso em que o rail aparece.
//
// O motivo é o rail: os quatro destinos deste menu estão à vista na
// coluna da esquerda a partir de 1200px. Manter o botão aqui seria a
// segunda porta para os mesmos quatro lugares, na mesma tela. O dono
// olhou e mandou tirar.
//
// ---------- e por que os itens não viram botões soltos na barra ----------
// A pergunta some acima de 1200px, mas continua de pé ENTRE 560 e
// 1200 — onde não há rail e o menu é o único caminho. A conta, medida
// no Chromium com o container de 1080px:
//
//   espaço livre na barra                549px
//   os 4 itens como botões inline        579px   (sem a dica do gesto)
//
// Faltam 30px — eles quebrariam a linha, que é exatamente o defeito que
// criou o menu. Cabe com rótulo curto ("Sortear", "Selecionar",
// "Arquivadas"): ~441px. O custo é o de baixo — "ou segure um card" é a
// única coisa na barra que ensina o gesto de seleção, e some junto.
//
// Fica anotado para a conta não ser refeita: não é preguiça, é medida.
//
// ---------- e por que também não vira COLUNA de filtros ----------
// A ideia seguinte, quando a de cima é recusada: em vez de espalhar os
// controles na barra horizontal, pôr uma coluna estreita à esquerda do
// conteúdo, como fazem as galerias de componentes. Ela não disputa os
// 549px da barra — disputa a largura do container. É outra pergunta, e
// mereceu régua própria.
//
// Medido no Chromium, com o DOM real dos cards e o rail de 200px já
// descontado. A largura de UM card em duas colunas:
//
//                     hoje    coluna 200px   coluna 160px
//   1200px            457px       351px          371px
//   1440px            495px       390px          409px
//   1600px            611px       505px          524px
//
// O teto de conforto já está medido e escrito no `.cards` do index.css:
// com TRÊS colunas o card ia a ~430px, e isso foi recusado por apertar
// (ele tem capa + título + selos + sinopse + stepper).
//
// A coluna de filtros põe o card ABAIXO desse número em 1200 e em 1440
// — 351px e 390px com 200px de coluna, e 371px e 409px mesmo
// estreitando-a para 160px. Só passa a caber a partir de 1600px.
//
// E aí esbarra na mesma objeção do menu, logo acima: fazer só a partir
// de 1600px é ter duas estantes diferentes no PC, uma para cada faixa
// de monitor. A resposta é a mesma pelo mesmo motivo.
//
// ---------- o botão "Novidades" saiu daqui ----------
// Ele disparava à mão a conferida de capítulos novos — que o
// `useNovidades` já faz sozinho, uma vez por dia, ao abrir o app. Era um
// gatilho manual para algo automático.
//
// E o ícone atrapalhava: era uma LUPA, logo abaixo do campo de busca, e
// no celular o rótulo some (`.subbar .btn-txt { display: none }`). Sobrava
// um ícone de pesquisa que não pesquisava nada.
//
// O que se perdeu: forçar uma re-conferida no mesmo dia. O
// `jaConferiuHoje()` segura a automática até o dia virar, e agora não há
// como furar essa espera. Se um dia isso incomodar, o lugar é o menu
// "⋯ Mais", com o rótulo por extenso — não um ícone mudo na barra.
export default function Toolbar() {
  const {
    busca,
    setBusca,
    filtroTipo,
    viewMode,
    setView,
    tagsAtivas,
    notaMin,
    abrirForm,
    abrirStats,
    abrirRoleta,
    pendentes,
    mostrarArquivadas,
    alternarArquivadas,
    selecionarPrimeira,
    selecionadas,
  } = useCampos(
    "busca",
    "setBusca",
    "filtroTipo",
    "viewMode",
    "setView",
    "tagsAtivas",
    "notaMin",
    "abrirForm",
    "abrirStats",
    "abrirRoleta",
    "pendentes",
    "mostrarArquivadas",
    "alternarArquivadas",
    "selecionarPrimeira",
    "selecionadas"
  );

  // ---------- a contagem descreve A LISTA, não a estante ----------
  // Era `useObrasAtivas()`, ou seja, tudo que não está arquivado. Ela
  // dizia "142 obras" com a busca cheia e três cartões na tela — e
  // mentia antes mesmo de qualquer busca, porque escolher a aba "Lendo"
  // já não mudava o número.
  //
  // As duas listas ficam porque as duas informações importam: `lista` é
  // o que está desenhado logo abaixo desta linha, `todas` é o tamanho da
  // estante. Quando as duas divergem, o texto mostra as duas ("3 de
  // 142") em vez de escolher uma e esconder a outra.
  const lista = useObrasFiltradas();
  const todas = useObrasAtivas();
  // ---------- o modo de visualização deixou de ser um ciclo ----------
  // Era UM botão que avançava lista → grade → compacto → lista. Três
  // problemas, e o terceiro é o que decide:
  //
  //  1. não dizia quantos modos existem, nem em qual se está — o rótulo
  //     era o PRÓXIMO modo, então "Grade" queria dizer "você está na
  //     lista";
  //  2. não havia caminho direto: de lista para compacto eram dois
  //     toques, e de compacto para grade, dois também;
  //  3. o glifo (▦ ≡ ▤) era texto do botão, e no celular o rótulo some —
  //     sobrava um caractere sozinho, que precisou de `aria-hidden` e de
  //     `title` para o leitor de tela ter o que anunciar.
  //
  // Um `Segmentado` resolve os três de uma vez, com o mesmo espaço: as
  // três opções à vista, a marca deslizando entre elas, e o nome de cada
  // uma no botão.
  //
  // Três modos, não quatro: o Quadro saiu (ver `VIEWS` no uiSlice.js).
  const MODOS = [
    { id: "lista", rotulo: "Lista", ico: <IconLivroFechado /> },
    { id: "grade", rotulo: "Grade", ico: <IconGrade /> },
    { id: "compacto", rotulo: "Compacto", ico: <IconOrdenar /> },
  ];

  const [menu, setMenu] = useState(false);
  const [filtros, setFiltros] = useState(false);
  // A âncora do popover no PC: a `Camada` nasce colada ao botão que a
  // abriu, e não no meio da tela.
  const botaoFiltros = useRef(null);
  const quantosFiltros = contarFiltros({
    tipo: filtroTipo,
    tags: tagsAtivas,
    notaMin,
    busca,
  });
  const caixa = useRef(null);
  // `lista` já é o nome da lista de obras neste arquivo
  const caixaDoMenu = useRef(null);

  // fecha o menu ao tocar fora
  useEffect(() => {
    if (!menu) return;
    const fora = (e) => {
      if (caixa.current && !caixa.current.contains(e.target)) setMenu(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [menu]);

  // ---------- este menu não tinha teclado nenhum ----------
  // Nem Escape, nem setas. `role="menu"` promete as duas coisas, e o
  // menu de conta do rail já as cumpria — o hook é aquele comportamento
  // tirado de lá para não existir em duas versões.
  const fecharMenu = useCallback(() => setMenu(false), []);
  useTeclasDeMenu(caixaDoMenu, menu, fecharMenu);

  const noMenu = (acao) => () => {
    setMenu(false);
    acao();
  };

  return (
    // ---------- as duas fileiras são UM instrumento ----------
    // Elas eram irmãs soltas: a de cima com a busca e o "Nova obra", a de
    // baixo com contagem, visualização, filtros e o menu. Duas caixas sem
    // relação declarada, com margens diferentes, que no PC liam como duas
    // barras de coisas diferentes — e não são: as duas respondem "o que
    // eu quero ver, e como".
    //
    // O invólucro não muda nada no celular (ele não tem borda nem fundo
    // lá); a partir de 900px ele vira a faixa única que o desenho pede.
    // Um `<div>` que só ganha forma numa largura é mais barato que dois
    // ramos de JSX.
    <>
      <div className="barra-trabalho">
        <div className="toolbar">
          <input
            className="search"
            type="search"
            placeholder="Buscar nome, #tag ou pasta…"
            aria-label="Buscar obra pelo nome"
            autoComplete="off"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <button className="add-btn" onClick={() => abrirForm(null)}>
            + Nova obra
          </button>
        </div>

        <div className="subbar">
          {/* O total de capítulos/episódios/minutos lidos saiu daqui: já
            mora no Perfil, e repeti-lo na estante era a mesma conta
            duas vezes na tela. A contagem de obras fica — ela descreve
            ESTE filtro, não a leitura acumulada, e o Perfil não tem
            como saber "3 de 142" de um filtro que só existe aqui. */}
          <span className="mono">
            {lista.length === todas.length
              ? `${lista.length} obras`
              : `${lista.length} de ${todas.length} obras`}
            {mostrarArquivadas && " · vendo o arquivo"}
          </span>
          {/* ---------- "pendente" não dizia pendente de quê ----------
            Esta caixa mora numa fileira de FILTROS. "1 pendente", ali,
            lê-se como "1 obra pendente" — mais um filtro —, e não como
            "1 alteração ainda não enviada", que é o que ela significa. A
            explicação existia só no `title`, e `title` no celular não
            aparece nunca: quem usa o app no telefone jamais viu.

            `role="status"` é o mesmo caminho do Toast e do BackupCard:
            quando o número muda, quem usa leitor de tela ouve, em vez de
            precisar varrer a barra para descobrir que ainda há coisa
            presa. O nome acessível é o próprio texto visível — por isso
            não há `aria-label` aqui: um rótulo escondido diferente do
            que está escrito quebra o comando de voz. */}
          {pendentes > 0 && (
            <span className="fila-badge" role="status" title="Alterações aguardando conexão">
              <IconEnviar aria-hidden="true" />
              {pendentes === 1 ? "1 alteração a enviar" : `${pendentes} alterações a enviar`}
            </span>
          )}
          <span className="spacer" />

          <Segmentado
            className="subbar-modos"
            opcoes={MODOS}
            valor={viewMode}
            onChange={setView}
            rotulo="Modo de visualização"
            como="tablist"
            idPainel="lista-obras"
          />

          {/* ---------- uma porta só para todos os filtros ----------
            Tipo, ordenação, tags, modo E/OU e nota mínima moravam em
            três lugares e duas gramáticas: dois `<select>` aqui e um
            painel dentro da `Tagbar`. Agora são uma `Camada` — folha no
            celular, popover ancorado no PC.

            O número no botão é o que a `Tagbar` mostra em chips logo
            abaixo. Os dois de propósito: o botão diz QUANTOS antes de
            abrir, os chips dizem QUAIS e desligam com um toque. */}
          <button
            ref={botaoFiltros}
            className={`stats-btn ${quantosFiltros ? "on" : ""}`}
            onClick={() => setFiltros(true)}
            aria-expanded={filtros}
          >
            <IconEtiqueta aria-hidden="true" />
            <span className="btn-txt"> Filtros</span>
            {quantosFiltros > 0 && <span className="con-badge">{quantosFiltros}</span>}
          </button>

          {/* menos usados ficam agrupados para a barra não estourar */}
          <span className="menu-wrap" ref={caixa}>
            <button
              className={`stats-btn ${menu ? "on" : ""}`}
              onClick={() => setMenu(!menu)}
              aria-expanded={menu}
              title="Mais opções"
            >
              {/* mesmo caso do glifo acima: sem o `aria-hidden`, o nome do
                botão no celular virava "⋯" em vez de "Mais opções" */}
              <span aria-hidden="true">⋯</span>
              <span className="btn-txt"> Mais</span>
            </button>

            {menu && (
              <div className="menu-lista" role="menu" ref={caixaDoMenu} aria-label="Mais opções">
                <button role="menuitem" onClick={noMenu(abrirStats)}>
                  <IconGrafico /> Estatísticas
                </button>
                <button role="menuitem" onClick={noMenu(abrirRoleta)}>
                  <IconDado /> Sortear o que ler
                </button>
                {/* ---------- o gesto precisa ser dito em algum lugar ----------
                  No celular a seleção nasce SEGURANDO um card, e nada na
                  tela anunciava isso: quem não descobrisse por acidente
                  nunca saberia que existe.

                  A dica fica aqui, e não num aviso flutuante, porque este
                  é o lugar onde a pessoa já veio procurar a função — e ela
                  aparece toda vez, não só na primeira. O verbete do guia
                  cobre quem procura antes; esta linha cobre quem procura
                  na hora. */}
                <button role="menuitem" onClick={noMenu(selecionarPrimeira)}>
                  <IconMarcar />{" "}
                  {selecionadas.length ? (
                    "Cancelar seleção"
                  ) : (
                    <>
                      Selecionar várias <span className="menu-dica">ou segure um card</span>
                    </>
                  )}
                </button>
                <button role="menuitem" onClick={noMenu(alternarArquivadas)}>
                  <IconCaixa /> {mostrarArquivadas ? "Voltar à estante" : "Ver arquivadas"}
                </button>
              </div>
            )}
          </span>

          {/* ---------- os dois `<select>` saíram daqui ----------
            Eram "Todos os tipos" e "Ordenar:", e os dois foram para a
            `FiltrosCamada`. O que se ganha não é só espaço na barra: o
            rótulo "Ordenar:" precisava sair da tela no celular (com uma
            regra de CSS só para isso, para o nome não sumir do leitor de
            tela junto), e dentro da camada ele é visível em qualquer
            largura. A ordenação também ganhou a quarta opção — "Nota" —,
            que o `lib/filtros.js` sempre soube fazer e o `<select>`
            nunca ofereceu. */}
        </div>
      </div>

      {filtros && (
        <Suspense fallback={null}>
          <FiltrosCamada ancora={botaoFiltros} onFechar={() => setFiltros(false)} />
        </Suspense>
      )}
    </>
  );
}
