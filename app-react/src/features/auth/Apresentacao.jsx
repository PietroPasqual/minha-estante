import {
  BORDAO,
  TAGLINE,
  SUBTITULO,
  IMPORTACAO,
  LEGENDA_EXEMPLO,
  TITULO_DESTAQUES,
  EXEMPLOS,
  destaquesDaApresentacao,
} from "../../lib/apresentacao";
import Card from "../../components/Card";
import { ICONE_GUIA } from "../../components/IconesGuia";
import Marca from "../../components/Marca";
import RodapePublico from "./RodapePublico";
import { USO_ATUAL } from "../../lib/informacoesPublicas";

// ---------- Página de apresentação ----------
// A tela que quem NUNCA usou o app vê primeiro. Existe porque a única
// página indexável do site era o formulário de login: nada para o Google
// mostrar, e ninguém decide criar conta a partir de um campo de email
// vazio. Quem já entrou neste aparelho não vê isto — ver
// PortaDeEntrada.jsx.
//
// ---------- a ordem, de cima para baixo ----------
// Bordão, tagline, subtítulo, as duas portas; depois a amostra (os dois
// cards com uma legenda), os seis destaques com um título de grupo, e um
// fechamento que repete o bordão e a porta principal. A primeira versão
// abria pela tagline e terminava nos destaques: quem rolava até o fim
// tinha de voltar ao topo para decidir.

// ---------- o acento vermelho é um `<span>` DENTRO da frase ----------
// O `BORDAO` é um só (lib/apresentacao.js); aqui ele é partido na última
// palavra, e não reescrito: "não." vira um `span` com cor, e o resto fica
// texto puro no mesmo `h2`. Um `span` inline não interrompe a leitura —
// o leitor de tela lê o `h2` inteiro de uma vez, e o texto do título
// continua sendo exatamente a frase (o apresentacao-ordem.test.jsx
// confere). Se um dia o bordão mudar e a última palavra deixar de ser a
// que merece o acento, a cor sai daqui, não do texto.
const partesDoBordao = () => {
  const corte = BORDAO.lastIndexOf(" ");
  return [BORDAO.slice(0, corte + 1), BORDAO.slice(corte + 1)];
};

export default function Apresentacao({
  aoEntrar,
  aoExperimentar,
  carregandoDemo = false,
  aoCancelarDemo,
  referenciaDemo,
  aoAjuda,
}) {
  const destaques = destaquesDaApresentacao();
  const [inicio, acento] = partesDoBordao();

  return (
    <div id="apresentacao-view">
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
        </div>
      </header>

      <div className="apresenta-wrap">
        <section className="apresenta-hero">
          {/* ---------- e a apresentação pulava de H1 para H3 ----------
              Medido no navegador, em todas as sete larguras: `H1:
              Estanty` e depois `H3: Berserk` — o H3 dos cards de exemplo,
              que são decoração. Não havia H2 nenhum, e a página não tinha
              estrutura: quem navega por títulos ouvia a marca e caía
              direto num nome de mangá.

              O H2 era a tagline. Agora é o BORDÃO, pelo mesmo motivo: ele
              É a seção — a frase da página, o maior texto da tela. A
              tagline desceu um degrau e virou a explicação dele, num
              parágrafo. A caixa alta é do CSS (`text-transform`), e o
              texto fica em caixa normal para o leitor de tela ler a frase
              e não soletrá-la. */}
          <h2 className="apresenta-bordao display">
            {inicio}
            <span className="apresenta-bordao-acento">{acento}</span>
          </h2>
          <p className="apresenta-tagline">{TAGLINE}</p>
          <p className="apresenta-sub">{SUBTITULO}</p>
          {/* Dois caminhos, e não um. O botão único levava sempre ao
              modo "Entrar", e quem chega pela apresentação é justamente
              quem NÃO tem conta — tinha de entrar no formulário e achar
              o "criar conta" lá dentro. */}
          <div className="apresenta-portas">
            <p className="apresenta-gratuidade">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
              </svg>
              {USO_ATUAL}
            </p>
            <button type="button" className="btn-primary" onClick={() => aoEntrar("cadastro")}>
              Criar conta
            </button>
            {aoExperimentar && (
              <div className="apresenta-demo">
                <button
                  type="button"
                  className="btn-ghost"
                  ref={referenciaDemo}
                  aria-describedby="apresenta-demo-aviso"
                  onClick={carregandoDemo ? aoCancelarDemo : aoExperimentar}
                >
                  {carregandoDemo ? "Cancelar abertura" : "Experimentar uma estante"}
                </button>
                <p
                  id="apresenta-demo-aviso"
                  className="apresenta-demo-aviso"
                  role={carregandoDemo ? "status" : undefined}
                >
                  {carregandoDemo
                    ? "Carregando demonstração…"
                    : "Explore com exemplos, sem criar conta."}
                </p>
              </div>
            )}
            <button type="button" className="link-btn" onClick={() => aoEntrar("login")}>
              Já tenho conta
            </button>
            <div className="apresenta-importacao">
              <span className="apresenta-importacao-icone" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5" />
                </svg>
              </span>
              <p>
                <strong>{IMPORTACAO.titulo}</strong>
                {IMPORTACAO.desc}
              </p>
            </div>
          </div>
        </section>

        {/* ---------- o produto, e não um desenho dele ----------
            São os componentes `Card` DE VERDADE, os mesmos dois da
            vitrine do PC (ver VitrineEntrada.jsx, que explica por que
            card e não capa). Mostrar o componente acompanha o tema
            sozinho, não custa byte de imagem e não envelhece — uma
            captura de tela mentiria no dia seguinte a qualquer mudança.

            A legenda fica FORA do bloco inerte, de propósito: ela é a
            única coisa desta amostra que o leitor de tela recebe, e é o
            que diz que aquilo é uma amostra e não uma estante travada.

            Inerte de verdade, e não só para o ponteiro: os botões do
            card chamam a loja, e aqui não há sessão para eles mexerem.
            `pointer-events: none` cobria o dedo e `aria-hidden` cobria o
            leitor de tela; o teclado não era coberto por nenhum dos dois.
            Medido antes: 18 paradas de tabulação nesta tela, 16 delas
            aqui dentro, em TODAS as larguras — quem chega por teclado
            passava de "Já tenho conta" para dezesseis botões mortos
            dentro de uma região marcada como escondida. Ver o
            VitrineEntrada.jsx, que tem o histórico completo e o porquê
            de `inert=""` em vez de `inert={true}`. */}
        <div className="apresenta-exemplo">
          <p className="apresenta-legenda">{LEGENDA_EXEMPLO}</p>
          <div className="apresenta-cards" aria-hidden="true" inert="">
            {EXEMPLOS.map((obra) => (
              <Card key={obra.id} obra={obra} confirmando={false} novos={0} selecionada={false} />
            ))}
          </div>
        </div>

        {/* Os mesmos seis verbetes de lib/apresentacao.js, sem reescrever
            texto aqui — se um `desc` mudar no Guia, muda aqui sozinho. O
            ícone vem do mesmo mapa do Guia (IconesGuia.js), pelo mesmo
            motivo: uma fonte só, para as duas telas nunca desenharem o
            mesmo recurso de dois jeitos diferentes.

            ---------- o grupo tem título, e os seis desceram para h4 ----------
            Os seis nomes eram `h3` soltos embaixo do bordão: quem navega
            por títulos ouvia a promessa e, sem aviso, "Tipos de mídia".
            O grupo ganhou um `h3` que diz o que a lista é, e os nomes
            desceram um degrau — H1 → H2 → H3 → H4, sem pulo. A outra
            saída era um rótulo que não fosse título, e ela foi
            descartada: um `p` em maiúsculas com cara de título é
            exatamente o defeito do "Convites recebidos" do D24, e o
            grupo dos seis É uma seção da página. */}
        <section className="apresenta-recursos">
          <h3 className="apresenta-grupo">{TITULO_DESTAQUES}</h3>
          <ul className="apresenta-destaques">
            {destaques.map((d) => {
              const Icone = ICONE_GUIA[d.nome];
              return (
                <li className="apresenta-item" key={d.nome}>
                  <span className="apresenta-emo" aria-hidden="true">
                    <Icone />
                  </span>
                  <span className="apresenta-txt">
                    <h4 className="apresenta-nome">{d.nome}</h4>
                    <p className="apresenta-desc">{d.desc}</p>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- o fechamento ----------
            Quem rolou até aqui leu tudo e ainda não decidiu. Repetir o
            bordão (menor) e a porta principal poupa a volta ao topo. Só
            "Criar conta": quem já tem conta não precisa ler a página até
            o fim para achar a saída lateral, que está no alto. É um `p`,
            e não um segundo `h2` — a página tem uma frase principal, e
            esta é a lembrança dela. */}
        <section className="apresenta-fecho">
          <p className="apresenta-fecho-bordao display">{BORDAO}</p>
          <button type="button" className="btn-primary" onClick={() => aoEntrar("cadastro")}>
            Criar conta
          </button>
        </section>
        <RodapePublico aoAjuda={aoAjuda} />
      </div>
    </div>
  );
}
