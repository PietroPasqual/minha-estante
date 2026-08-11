import { TAGLINE, SUBTITULO, destaquesDaApresentacao } from "../../lib/apresentacao";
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
          <button type="button" className="btn-primary" onClick={aoEntrar}>
            Entrar
          </button>
        </section>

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
