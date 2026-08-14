import { TAGLINE, SUBTITULO, destaquesDaApresentacao } from "../../lib/apresentacao";
import Card from "../../components/Card";
import { EXEMPLOS } from "../../lib/apresentacao";
import { ICONE_GUIA } from "../../components/IconesGuia";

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
          <h1 className="display">
            Estanty
            <span className="bar" />
          </h1>
        </div>
      </header>

      <div className="apresenta-wrap">
        <section className="apresenta-hero">
          <p className="apresenta-tagline">{TAGLINE}</p>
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

            Inerte: os botões do card chamam a loja, e aqui não há sessão
            para eles mexerem. */}
        <div className="apresenta-exemplo" aria-hidden="true">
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
                  <span className="apresenta-nome">{d.nome}</span>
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
