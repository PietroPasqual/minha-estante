import { useEffect, useMemo, useState } from "react";
import * as feed from "../../services/feedService";
import { useStore } from "../../store/useStore";
import Capa from "../../components/Capa";
import BotaoQueroComecar from "./BotaoQueroComecar";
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
// ---------- a linha não abre nada; o botão dela adiciona ----------
// A linha continua não sendo um botão, e o motivo é o de sempre: não
// existe tela de MÍDIA neste app, só de obra da SUA estante, e uma obra
// em alta pode não estar na sua. Controle que promete um destino que não
// existe é pior que texto.
//
// O que faltava não era o destino: era a AÇÃO. "＋ Quero começar" tem
// para onde ir — a sua estante, que é tela que existe —, e é a mesma
// ação que a tira de baixo já oferecia. Ver a semana inteira sem poder
// guardar nada dela era a lista pedindo para ser lida e esquecida.
//
// (Quem for criar a tela de mídia troca o `<div>` de baixo por um botão
// e passa o destino aqui, com o cuidado de não aninhar o botão de
// adicionar dentro dele.)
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
function Populares({ lista, obraDe, aoAdicionar, aoAbrir }) {
  // A tira só existe com conteúdo. Nem esqueleto, nem cartão vazio
  // explicando que está vazio: quem não tem nada aqui é o catálogo, e
  // isso é pendência nossa, não de quem lê.
  if (!lista || lista.length === 0) return null;

  return (
    <section className="populares">
      <h3 className="populares-titulo display">Populares de sempre</h3>
      {/* O subtítulo não é enfeite: sem ele, "populares" não diz POR QUE
          — e a tira passaria a parecer uma seleção de alguém. Diz o
          número que ordena a lista e o tamanho dela. */}
      <p className="populares-sub">As dez obras que mais aparecem nas estantes.</p>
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
        tabIndex={0}
        role="region"
        aria-label="As obras mais populares de sempre"
      >
        {lista.map((m, i) => {
          const { unidade } = tipoDe(m);
          return (
            <article className="popular-card" key={m.midia_id}>
              <div className="popular-capa">
                <Capa url={m.capa_url} nome={m.titulo} />
                {/* `aria-hidden` porque a posição JÁ está dita pela ordem
                    dos cartões: quem ouve a tira ouve o primeiro
                    primeiro. Lido em voz alta, um "1" solto entre a capa
                    e o título só atrapalha. */}
                <span className="popular-posicao display" aria-hidden="true">
                  {i + 1}
                </span>
              </div>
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

export default function EmAlta() {
  // `null` é "ainda perguntando", `[]` é "não há nada". São dois textos
  // diferentes, e trocá-los faria a tela dizer "ninguém mexeu em nada"
  // enquanto a resposta estava no ar.
  const [lista, setLista] = useState(null);
  // `[]` como inicial, e não `null`: a tira não tem estado de
  // carregamento próprio — ela simplesmente não existe até chegar
  // conteúdo. Um esqueleto piscando ao lado de uma lista que já
  // carregou seria movimento sem informação.
  const [populares, setPopulares] = useState([]);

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
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const irParaObra = useStore((s) => s.irParaObra);
  const indice = useMemo(() => indiceDaEstante(obras), [obras]);
  const obraDe = (m) => indice.obraDe(m);

  useEffect(() => {
    let vivo = true;
    // As duas juntas: são consultas independentes, e encadeá-las faria
    // a segunda esperar a primeira sem precisar.
    feed.emAltaAgora().then((l) => vivo && setLista(l));
    feed.popularesDeSempre().then((l) => vivo && setPopulares(l));
    return () => {
      vivo = false;
    };
  }, []);

  if (lista === null) return <div className="loading mono">carregando…</div>;

  // ---------- a semana vazia não esvazia a aba ----------
  // "Em alta" fica vazio sempre que ninguém usa o app por sete dias, e
  // isso é o normal num app pequeno. Sem a tira embaixo, a aba inteira
  // vira um kaomoji — com ela, ainda há o que ver enquanto a semana não
  // acontece.
  if (lista.length === 0) {
    return (
      <>
        <div className="empty">
          <div className="kao">(・_・)</div>
          <div className="big display">Ainda sem nada em alta</div>
          {/* Diz o que falta acontecer, e não o que falta ser configurado:
              a pendência do catálogo é nossa, não de quem lê. */}
          <p>Quando três ou mais pessoas mexerem na mesma obra numa semana, ela aparece aqui.</p>
        </div>
        <Populares
          lista={populares}
          obraDe={obraDe}
          aoAdicionar={adicionarDoCatalogo}
          aoAbrir={irParaObra}
        />
      </>
    );
  }

  return (
    <>
      <ul className="em-alta">
        {lista.map((m) => (
          <li key={m.midia_id}>
            {/* Daqui não se chega a pessoa nenhuma, e isso é o desenho: o
              número é sobre um conjunto. */}
            <div className="em-alta-item">
              <Capa url={m.capa_url} nome={m.titulo} />
              <span className="em-alta-texto">
                <strong>{m.titulo}</strong>
                <span className="label-hint">
                  {m.n_pessoas} {m.n_pessoas === 1 ? "pessoa" : "pessoas"} esta semana
                  {m.tipo ? ` · ${tipoDe(m).label}` : ""}
                </span>
              </span>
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
      <Populares
        lista={populares}
        obraDe={obraDe}
        aoAdicionar={adicionarDoCatalogo}
        aoAbrir={irParaObra}
      />
    </>
  );
}
