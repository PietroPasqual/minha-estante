import { TAGLINE, SUBTITULO, destaquesDaApresentacao } from "../../lib/apresentacao";
import Card from "../../components/Card";
import { EXEMPLOS } from "../../lib/apresentacao";
import { ICONE_GUIA } from "../../components/IconesGuia";
import Marca from "../../components/Marca";

// ---------- Página de apresentação ----------
// A tela que quem NUNCA usou o app vê primeiro. Existe porque a única
// página indexável do site era o formulário de login: nada para o Google
// mostrar, e ninguém decide criar conta a partir de um campo de email
// vazio. Quem já entrou neste aparelho não vê isto — ver
// PortaDeEntrada.jsx.
//
// Sem CSS próprio ainda: as classes abaixo (apresenta-*) são o que o
// passo 3 do plano estiliza. Renderizar sem estilo primeiro deixa a
// estrutura e os testes de comportamento resolvidos antes de qualquer
// decisão visual — e decisão visual só se toma OLHANDO a tela renderizada
// (passo 4), não imaginando.
export default function Apresentacao({ aoEntrar }) {
  const destaques = destaquesDaApresentacao();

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

              A tagline é o H2 porque ela É a seção: é a promessa da
              página, o que o Google mostra, e o único ponto de ousadia
              que o E7 deixou. O estilo não muda de mão — `.apresenta-tagline`
              já declara margem, corpo e peso, então o `<h2>` não traz
              nada do navegador junto. */}
          <h2 className="apresenta-tagline">{TAGLINE}</h2>
          <p className="apresenta-sub">{SUBTITULO}</p>
          {/* Dois caminhos, e não um. O botão único levava sempre ao
              modo "Entrar", e quem chega pela apresentação é justamente
              quem NÃO tem conta — tinha de entrar no formulário e achar
              o "criar conta" lá dentro. */}
          <div className="apresenta-portas">
            <button type="button" className="btn-primary" onClick={() => aoEntrar("cadastro")}>
              Criar conta
            </button>
            <button type="button" className="link-btn" onClick={() => aoEntrar("login")}>
              Já tenho conta
            </button>
          </div>
        </section>

        {/* ---------- o produto, e não um desenho dele ----------
            São os componentes `Card` DE VERDADE, os mesmos dois da
            vitrine do PC (ver VitrineEntrada.jsx, que explica por que
            card e não capa). Mostrar o componente acompanha o tema
            sozinho, não custa byte de imagem e não envelhece — uma
            captura de tela mentiria no dia seguinte a qualquer mudança.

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
        <div className="apresenta-exemplo" aria-hidden="true" inert="">
          {EXEMPLOS.map((obra) => (
            <Card key={obra.id} obra={obra} confirmando={false} novos={0} selecionada={false} />
          ))}
        </div>

        {/* Os mesmos seis verbetes de lib/apresentacao.js, sem reescrever
            texto aqui — se um `desc` mudar no Guia, muda aqui sozinho. O
            ícone vem do mesmo mapa do Guia (IconesGuia.js), pelo mesmo
            motivo: uma fonte só, para as duas telas nunca desenharem o
            mesmo recurso de dois jeitos diferentes. */}
        <ul className="apresenta-destaques">
          {destaques.map((d) => {
            const Icone = ICONE_GUIA[d.nome];
            return (
              <li className="apresenta-item" key={d.nome}>
                <span className="apresenta-emo" aria-hidden="true">
                  <Icone />
                </span>
                <span className="apresenta-txt">
                  {/* Título de verdade, e não um `span` em maiúsculas com
                      cara de título — que foi exatamente o defeito do
                      "Convites recebidos" no D24. Eles são os seis nomes
                      da lista, um nível abaixo da promessa: H1 → H2 → H3,
                      sem degrau pulado. */}
                  <h3 className="apresenta-nome">{d.nome}</h3>
                  <p className="apresenta-desc">{d.desc}</p>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
