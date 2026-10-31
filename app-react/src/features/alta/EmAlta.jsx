import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as feed from "../../services/feedService";
import { useStore } from "../../store/useStore";
import Capa from "../../components/Capa";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import { IconChevronEsq, IconChevronDir } from "../../components/Icons";
import { prefereMenosMovimento } from "../../lib/media";
import ErrorBoundary from "../../components/ErrorBoundary";
import BotaoQueroComecar from "./BotaoQueroComecar";
import BuscaCatalogo from "./BuscaCatalogo";
import EstadoDaSecao from "./EstadoDaSecao";
import FichaMidia from "./FichaMidia";
import ParaVoce from "./ParaVoce";
import { indiceDaEstante } from "../../lib/vinculoCatalogo";
import { fmtChap, tipoDe } from "../../lib/helpers";
import "./alta.css";

// ---------- Em alta esta semana ----------
// A lista NÃO se chama "mais lidos", e o nome é a decisão: o
// `atividades.sql` optou por não gerar evento por capítulo (quem lê 12
// numa noite mataria o feed), então não existe no banco quantidade de
// capítulo lido por obra. O que existe é quantas PESSOAS DISTINTAS
// mexeram na obra em sete dias — e o título tem de descrever o número
// que está embaixo dele.
//
// A tela lê a tabela pronta pela `em_alta_agora()`. Nada de `atividades`
// aqui: ver o cabeçalho do supabase/em-alta.sql.
//
// ---------- a linha finalmente tem para onde levar ----------
// Ela passou anos sem ser clicável, e o motivo estava certo: não existia
// tela de MÍDIA neste app — só de obra da SUA estante —, e uma obra em
// alta pode não estar na sua. Controle que promete um destino que não
// existe é pior que texto.
//
// A ficha é esse destino. Ela não é a obra da estante: é a consulta sobre
// a MÍDIA, aberta por cima da lista, e é o que responde "o que é isso?"
// para quem não conhece o título.
//
// ---------- dois controles, e nunca um dentro do outro ----------
// Cada item tem exatamente dois: o corpo (capa e nome), que ABRE a ficha,
// e o botão do fim, que ADICIONA. Botão dentro de botão não é HTML
// válido, e o efeito prático é pior que o formal — o toque no filho sobe
// para o pai, e adicionar abriria a ficha junto. Por isso o corpo é um
// `<button>` irmão do outro, e não um invólucro dele.
// ---------- As mais populares de sempre ----------
// A irmã sem janela da lista de cima, e o nome também é decisão. Foi
// pedida como "mais vistas de todo o tempo": ESTE APP NÃO TEM
// VISUALIZAÇÃO — não existe evento de "abriu a obra" nem contador de
// exibição, e inventar um seria inventar o dado.
//
// O que existe é quantas PESSOAS DISTINTAS têm a obra na estante, e é
// isso que cada cartão escreve embaixo da capa. Mesma regra que fez a
// lista de cima não se chamar "mais lidos": o título tem de descrever o
// número que está debaixo dele.
//
// ---------- por que carrossel, e não outra lista ----------
// Empilhar vinte capas embaixo de dez linhas faria a aba virar uma
// rolagem só, e as duas coisas competiriam pela mesma leitura vertical.
// A tira horizontal diz, pela forma, que é outro assunto — e cabe numa
// altura fixa qualquer que seja o número de itens.
function Populares({
  lista,
  carregando,
  erro,
  aoTentar,
  obraDe,
  aoAdicionar,
  aoAbrir,
  aoAbrirFicha,
}) {
  const tira = useRef(null);
  // Setas para quem usa mouse: rolar de lado sem dedo exigia Shift + roda
  // ou arrastar a barra. Um passo é pouco mais que dois cartões (144px +
  // 12px de vão). O dedo e o teclado seguem como estavam.
  const rolarTira = (sentido) =>
    tira.current?.scrollBy({
      left: sentido * 320,
      behavior: prefereMenosMovimento() ? "auto" : "smooth",
    });
  // ---------- vazia some; QUEBRADA fala ----------
  // A tira não tem estado de carregamento próprio: ela simplesmente não
  // existe até chegar conteúdo, e um esqueleto piscando ao lado de uma
  // lista já carregada seria movimento sem informação. Vazia ela também
  // some — quem não tem nada aqui é o catálogo, e isso é pendência nossa,
  // não de quem lê.
  //
  // Falhar é outra coisa, e é a que sumia em silêncio: a tira
  // desaparecia igualzinho, e a aba ficava com metade do conteúdo sem
  // nada explicando. Agora a falha tem linha e tem saída.
  if (erro) {
    return (
      <section className="populares">
        <CabecalhoSecao titulo="Populares de sempre" nivel={3} />
        <EstadoDaSecao erro aoTentar={aoTentar} oQue="as populares" />
      </section>
    );
  }
  if (carregando || !lista || lista.length === 0) return null;

  return (
    <section className="populares">
      {/* O subtítulo não é enfeite: sem ele, "populares" não diz POR QUE
          — e a tira passaria a parecer uma seleção de alguém. Diz o
          número que ordena a lista e o tamanho dela. */}
      <CabecalhoSecao
        titulo="Populares de sempre"
        nivel={3}
        subtitulo="As dez obras que mais aparecem nas estantes."
      >
        <span className="populares-setas">
          <button
            type="button"
            className="icon-btn"
            onClick={() => rolarTira(-1)}
            aria-label="Ver as anteriores"
          >
            <IconChevronEsq aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => rolarTira(1)}
            aria-label="Ver as próximas"
          >
            <IconChevronDir aria-hidden="true" />
          </button>
        </span>
      </CabecalhoSecao>
      {/* ---------- a tira precisa receber foco ----------
          Uma região que rola só com o dedo não existe para quem usa
          teclado: o WCAG 2.1.1 pede que conteúdo rolável seja operável
          por teclado, e `tabIndex={0}` é o que faz as setas rolarem o
          container — comportamento nativo do navegador, sem JavaScript.

          `role="region"` com rótulo é o par certo para isso, e o
          `jsx-a11y/no-noninteractive-tabindex` é falso positivo aqui:
          ele libera só `tabpanel` por padrão, e não conhece este caso.
          Desligado só AQUI, e não na configuração do projeto — a
          exceção é deste elemento, não uma permissão geral. O par
          disable/enable e não `disable-next-line`: o atributo não fica
          na linha seguinte ao comentário depois que o Prettier quebra a
          abertura da tag, e a diretiva passaria ao largo. */}
      {/* eslint-disable jsx-a11y/no-noninteractive-tabindex */}
      <div
        className="populares-tira"
        ref={tira}
        tabIndex={0}
        role="region"
        aria-label="As obras mais populares de sempre"
      >
        {lista.map((m, i) => {
          const { unidade } = tipoDe(m);
          return (
            <article className="popular-card" key={m.midia_id}>
              {/* O cartão inteiro abre a ficha, menos o botão de baixo. O
                  rótulo acessível diz de qual obra é a ficha: a tira tem
                  dez cartões, e "Berserk" sozinho não diria o que o toque
                  vai fazer. */}
              <button
                type="button"
                className="popular-abrir"
                onClick={() => aoAbrirFicha(m)}
                aria-label={`Ver a ficha de ${m.titulo}`}
              >
                <span className="popular-capa">
                  <Capa url={m.capa_url} nome={m.titulo} />
                  {/* `aria-hidden` porque a posição JÁ está dita pela ordem
                      dos cartões: quem ouve a tira ouve o primeiro
                      primeiro. Lido em voz alta, um "1" solto entre a capa
                      e o título só atrapalha. */}
                  <span className="popular-posicao display" aria-hidden="true">
                    {i + 1}
                  </span>
                </span>
                <strong className="popular-nome">{m.titulo}</strong>
                {/* ---------- duas linhas, e de propósito ----------
                    Em 108px "5 pessoas têm · 28 ep." quebra sozinho, e a
                    quebra cai em lugar feio. Separadas, cada linha é curta
                    o bastante para nunca quebrar, e a coluna fica alinhada
                    entre os cartões. */}
                <span className="popular-dados label-hint">
                  {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa tem" : "pessoas têm"}
                </span>
                {/* Nulo quando ninguém preencheu — e aí a tela não escreve
                    nada, porque "0 cap." parece obra vazia. */}
                {m.total != null && (
                  <span className="popular-total label-hint">
                    {fmtChap(m.total)} {unidade}
                  </span>
                )}
              </button>
              {/* O MESMO botão da lista da semana, e é o ponto: uma obra
                  que aparece nas duas listas não pode oferecer dois
                  caminhos diferentes na mesma tela. */}
              <BotaoQueroComecar
                midia={m}
                obra={obraDe(m)}
                aoAdicionar={aoAdicionar}
                aoAbrir={aoAbrir}
                className="popular-add"
              />
            </article>
          );
        })}
      </div>
      {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
    </section>
  );
}

// ---------- a ficha, montada aqui e não no `App.jsx` ----------
// As outras camadas do app moram lá porque são chamadas de várias telas.
// Esta é da descoberta e só: quem a abre são as duas listas logo acima, e
// mantê-la junto delas deixa o pedaço da seção "Em alta" completo — quem
// nunca abre a aba não baixa a ficha.
//
// O que ela NÃO faz por morar aqui é abrir mão do resto: o estado é da
// loja (`fichaAberta`), então o Voltar do Android a fecha como fecha
// qualquer modal — ver a tabela do `useRota.js`.
//
// `AnimatePresence` para a saída animada acontecer com o componente ainda
// montado, e `ErrorBoundary` pela mesma razão dos modais do `App.jsx`: um
// erro dentro da ficha fecha a ficha, e não a aba inteira.
function Ficha({ aberta, aoFechar }) {
  return (
    <AnimatePresence>
      {aberta && (
        <ErrorBoundary aoFechar={aoFechar}>
          {/* A `key` garante que trocar de obra remonte a ficha: sem ela,
              o "Ler mais" aberto numa obra continuaria aberto na
              seguinte, mostrando a sinopse inteira de outra. */}
          <FichaMidia key={aberta.midia_id || aberta.titulo} />
        </ErrorBoundary>
      )}
    </AnimatePresence>
  );
}

// ---------- uma consulta, três respostas ----------
// "Ainda perguntando", "não há nada" e "não deu para perguntar" são três
// coisas diferentes, e a tela dizia a mesma frase para as duas últimas: o
// serviço engolia todo erro e devolvia lista vazia (ver `feedService`).
// Quem abrisse a aba com o banco fora do ar lia "ninguém mexeu em nada
// esta semana" — uma afirmação sobre a comunidade, feita a partir de uma
// pergunta que nunca foi respondida.
//
// ---------- e as duas listas caem SEPARADAS ----------
// São duas consultas independentes (`em_alta_agora` e
// `populares_de_sempre`, dois arquivos SQL que podem ter sido rodados em
// épocas diferentes). Um efeito só, com as duas juntas, faria a falha de
// qualquer uma esvaziar a aba inteira. Um hook por lista mantém a metade
// que respondeu.
//
// `buscar` precisa ser referência ESTÁVEL — as duas chamadas passam a
// função do módulo (`feed.emAltaAgora`), que nunca muda.
function useSecao(buscar) {
  const [resposta, setResposta] = useState(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    buscar().then(
      (itens) => vivo && setResposta({ tentativa, itens: itens || [], erro: false }),
      () => vivo && setResposta({ tentativa, itens: [], erro: true })
    );
    return () => {
      vivo = false;
    };
  }, [buscar, tentativa]);

  // A resposta de uma tentativa anterior é descartada: quem tocou em
  // "Tentar novamente" está esperando a resposta NOVA.
  const atual = resposta && resposta.tentativa === tentativa ? resposta : null;
  return {
    itens: atual ? atual.itens : [],
    carregando: !atual,
    erro: Boolean(atual && atual.erro),
    recarregar: () => setTentativa((n) => n + 1),
  };
}

export default function EmAlta() {
  const semana = useSecao(feed.emAltaAgora);
  const populares = useSecao(feed.popularesDeSempre);

  // ---------- o que as duas listas precisam saber da sua estante ----------
  // Três coisas: se você já tem a obra, como adicioná-la e como chegar
  // nela quando já tem. A conferência é do `lib/vinculoCatalogo.js`, e
  // não daqui: a loja faz a MESMA pergunta antes de gravar, e duas
  // versões da comparação um dia respondem diferente — a tela dizendo
  // "Abrir na minha estante" enquanto a loja cria uma segunda cópia.
  //
  // O índice é montado uma vez por mudança na estante, e não uma busca
  // por cartão: com vinte cartões e centenas de obras, a versão ingênua é
  // vinte varreduras da lista a cada desenho.
  const obras = useStore((s) => s.obras);
  const contaAtual = useStore((s) => s.user && s.user.id);
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const irParaObra = useStore((s) => s.irParaObra);
  const abrirFicha = useStore((s) => s.abrirFicha);
  const fichaAberta = useStore((s) => s.fichaAberta);
  const fecharFicha = useStore((s) => s.fecharFicha);
  const indice = useMemo(() => indiceDaEstante(obras), [obras]);
  const obraDe = (m) => indice.obraDe(m);
  // ---------- procurando, a tela é sobre a procura ----------
  // As duas listas continuam existindo por baixo do campo. Elas somem
  // enquanto há texto digitado porque a pergunta em curso é outra: rolar
  // doze resultados e cair em "Em alta esta semana" faria a resposta
  // parecer parte da lista, e "Populares de sempre" viraria rodapé de uma
  // busca que ninguém pediu para completar.
  const procurando = useStore((s) => s.buscaCatalogo).trim().length > 0;

  // ---------- o campo de busca vem SEMPRE, e vem primeiro ----------
  // Ele não espera as listas: quem chegou aqui pelo atalho "Buscar no
  // catálogo" da estante já tem um termo digitado, e ver "carregando…" no
  // lugar do próprio campo seria perder a pergunta no caminho.
  //
  // ---------- e cada lista responde por si ----------
  // A semana carregando, vazia ou quebrada não mexe na tira das
  // populares, e vice-versa: são duas consultas independentes, e a aba
  // com metade do conteúdo é melhor que a aba vazia.
  const semanaCheia = semana.itens.length > 0;
  const conteudo = semanaCheia ? (
    <ul className="em-alta">
      {semana.itens.map((m) => (
        <li key={m.midia_id}>
          {/* Daqui não se chega a pessoa nenhuma, e isso é o desenho: o
              número é sobre um conjunto. */}
          <div className="em-alta-item">
            <button
              type="button"
              className="em-alta-abrir"
              onClick={() => abrirFicha(m)}
              aria-label={`Ver a ficha de ${m.titulo}`}
            >
              <Capa url={m.capa_url} nome={m.titulo} />
              <span className="em-alta-texto">
                <strong>{m.titulo}</strong>
                <span className="label-hint">
                  {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa" : "pessoas"} esta semana
                  {m.tipo ? ` · ${tipoDe(m).label}` : ""}
                </span>
              </span>
            </button>
            <BotaoQueroComecar
              midia={m}
              obra={obraDe(m)}
              aoAdicionar={adicionarDoCatalogo}
              aoAbrir={irParaObra}
              className="em-alta-add"
            />
          </div>
        </li>
      ))}
    </ul>
  ) : semana.carregando || semana.erro ? (
    <EstadoDaSecao
      carregando={semana.carregando}
      erro={semana.erro}
      aoTentar={semana.recarregar}
      oQue="o que está em alta"
    />
  ) : (
    // ---------- a semana vazia vira nota de rodapé ----------
    // "Em alta" fica vazio sempre que ninguém usa o app por sete dias, e
    // isso é o normal num app pequeno. Para quem acabou de chegar, abrir
    // a aba e dar de cara com "Ainda sem nada" era a primeira impressão
    // — com recomendações e populares prontas logo abaixo. Vazia, a
    // semana desce para o fim (ver o `return`) e vira uma linha discreta;
    // o que tem conteúdo sobe.
    <p className="label-hint em-alta-vazia">
      Ainda sem nada em alta esta semana: quando três ou mais pessoas mexerem na mesma obra, ela
      aparece aqui.
      {!populares.itens.length &&
        " Enquanto isso, o campo acima procura qualquer obra no catálogo."}
    </p>
  );
  const semanaVazia = !semanaCheia && !semana.carregando && !semana.erro;

  return (
    <>
      <BuscaCatalogo />
      {!procurando && (
        <>
          {!semanaVazia && conteudo}
          {/* ---------- "Para você" fica ENTRE as duas listas ----------
              Depois da semana, que é o assunto do momento, e antes das
              populares, que são a lista de sempre. A `key` é a conta: as
              preferências (o que foi dispensado, os gêneros escolhidos)
              são lidas na montagem, e trocar de conta precisa remontar
              com a gaveta certa — ver `lib/gostos.js`. */}
          <ParaVoce key={contaAtual} />
          <Populares
            lista={populares.itens}
            carregando={populares.carregando}
            erro={populares.erro}
            aoTentar={populares.recarregar}
            obraDe={obraDe}
            aoAdicionar={adicionarDoCatalogo}
            aoAbrir={irParaObra}
            aoAbrirFicha={abrirFicha}
          />
          {semanaVazia && conteudo}
        </>
      )}
      <Ficha aberta={fichaAberta} aoFechar={fecharFicha} />
    </>
  );
}
