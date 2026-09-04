import { useEffect, useMemo, useState } from "react";
import * as feed from "../../services/feedService";
import { useStore } from "../../store/useStore";
import Capa from "../../components/Capa";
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
// ---------- por que as linhas NÃO são clicáveis ----------
// Elas nasceram como botões, com um `aoAbrirMidia` que ninguém passava:
// pareciam clicáveis e não faziam nada. O motivo é que o destino não
// existe — este app não tem tela de MÍDIA, só de obra da SUA estante, e
// uma obra em alta pode não estar na sua.
//
// Botão morto é pior que texto: ele promete. Enquanto a tela de mídia
// não existir, a lista é uma lista. Quem for criá-la troca o `<div>` de
// baixo por um botão e passa o destino aqui — é a única mudança.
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
function Populares({ lista, naEstante, aoAdicionar }) {
  // Qual cartão está esperando o banco. A trava de verdade contra o
  // toque dobrado mora na store (ver `adicionarDoCatalogo`); isto aqui é
  // o que a pessoa VÊ — um botão que continua dizendo "＋ Adicionar"
  // depois do toque parece que não funcionou, e convida ao segundo.
  const [emCurso, setEmCurso] = useState(null);

  // A tira só existe com conteúdo. Nem esqueleto, nem cartão vazio
  // explicando que está vazio: quem não tem nada aqui é o catálogo, e
  // isso é pendência nossa, não de quem lê.
  if (!lista || lista.length === 0) return null;

  const adicionar = async (m) => {
    setEmCurso(m.midia_id);
    try {
      await aoAdicionar(m);
    } finally {
      setEmCurso(null);
    }
  };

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
          const tem = naEstante(m);
          const esperando = emCurso === m.midia_id;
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
              {/* ---------- o botão que faltava ----------
                  As linhas de cima continuam sem destino porque não
                  existe tela de mídia. Este botão não precisa de uma:
                  ele copia a obra para a SUA estante, que é tela que
                  existe. É a diferença entre "abrir" e "adicionar", e só
                  a segunda tem para onde ir. */}
              <button
                type="button"
                className={`con-btn popular-add${tem ? " ok" : ""}`}
                onClick={() => !tem && !esperando && adicionar(m)}
                disabled={tem || esperando}
                // O rótulo visível é curto para caber no cartão; o
                // acessível diz de qual obra se trata, porque a tira tem
                // dez botões iguais.
                aria-label={tem ? `${m.titulo} já está na sua estante` : `Adicionar ${m.titulo}`}
              >
                {tem ? "Na estante" : esperando ? "Adicionando…" : "＋ Adicionar"}
              </button>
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

  // ---------- o que a tira precisa saber da sua estante ----------
  // Só duas coisas: se você já tem a obra, e como adicioná-la. O
  // conjunto é montado uma vez por mudança na estante, e não uma busca
  // por cartão: com dez cartões e centenas de obras, a versão ingênua é
  // dez varreduras da lista a cada render.
  //
  // Nome em minúsculas junto com o `midia_id` porque a maior parte da
  // estante ainda não tem vínculo — a mesma razão da conferência dupla
  // em `adicionarDoCatalogo`, e o mesmo motivo de as duas morarem perto
  // uma da outra na cabeça de quem mexer nisto depois.
  const obras = useStore((s) => s.obras);
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const jaTenho = useMemo(() => {
    const ids = new Set();
    const nomes = new Set();
    for (const o of obras || []) {
      if (o.midia_id) ids.add(o.midia_id);
      if (o.name) nomes.add(o.name.toLowerCase());
    }
    return { ids, nomes };
  }, [obras]);
  const naEstante = (m) =>
    jaTenho.ids.has(m.midia_id) || jaTenho.nomes.has((m.titulo || "").toLowerCase());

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
        <Populares lista={populares} naEstante={naEstante} aoAdicionar={adicionarDoCatalogo} />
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
            </div>
          </li>
        ))}
      </ul>
      <Populares lista={populares} naEstante={naEstante} aoAdicionar={adicionarDoCatalogo} />
    </>
  );
}
