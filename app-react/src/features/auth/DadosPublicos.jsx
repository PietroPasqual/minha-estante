import {
  IconBaixar,
  IconCadeado,
  IconChatBalao,
  IconLixeira,
  IconOlho,
  IconPerfil,
} from "../../components/Icons";
import { EMAIL_SUPORTE } from "../../lib/informacoesPublicas";

const assuntos = [
  ["cadastro", "Cadastro"],
  ["visibilidade", "Visibilidade"],
  ["copias", "Cópias"],
  ["exclusao", "Excluir conta"],
];

function Caminho({ destino }) {
  return (
    <p className="dados-publicos-caminho">
      <span>Onde encontrar no app</span>
      <strong>Perfil › Configurações › {destino}</strong>
    </p>
  );
}

function Cabecalho({ icone: Icone, numero, titulo, id }) {
  return (
    <div className="dados-publicos-cartao-topo">
      <span className="dados-publicos-icone">
        <Icone aria-hidden="true" />
      </span>
      <h3 id={id} tabIndex={-1} className="dados-publicos-alvo">
        {titulo}
      </h3>
      <span className="dados-publicos-numero" aria-hidden="true">
        {numero}
      </span>
    </div>
  );
}

export default function DadosPublicos({ visibilidade }) {
  const irPara = (evento, assunto) => {
    const titulo = evento.currentTarget
      .closest(".dados-publicos")
      ?.querySelector(`#dados-publicos-${assunto}`);
    titulo?.focus({ preventScroll: true });
    titulo?.scrollIntoView?.({ block: "start", behavior: "instant" });
  };

  return (
    <div className="dados-publicos">
      <div className="dados-publicos-resumo">
        <span className="dados-publicos-resumo-icone">
          <IconCadeado aria-hidden="true" />
        </span>
        <div>
          <p className="dados-publicos-etiqueta">Antes de criar sua conta</p>
          <p className="dados-publicos-lead">Seu perfil, sua estante, suas escolhas.</p>
          <p>
            Entenda o cadastro e saiba onde controlar a visibilidade, baixar cópias e encerrar sua
            conta.
          </p>
        </div>
      </div>

      <nav className="dados-publicos-atalhos" aria-label="Ir para um assunto sobre seus dados">
        {assuntos.map(([id, rotulo]) => (
          <button
            type="button"
            key={id}
            aria-controls={`dados-publicos-${id}`}
            onClick={(e) => irPara(e, id)}
          >
            {rotulo}
            <span aria-hidden="true">↓</span>
          </button>
        ))}
      </nav>

      <div className="dados-publicos-grade">
        <section className="dados-publicos-cartao" aria-labelledby="dados-publicos-cadastro">
          <Cabecalho
            id="dados-publicos-cadastro"
            icone={IconPerfil}
            numero="01"
            titulo="Seu cadastro"
          />
          <dl className="dados-publicos-campos">
            <div>
              <dt>Email</dt>
              <dd>Para entrar, confirmar sua conta e recuperar a senha.</dd>
            </div>
            <div>
              <dt>Senha</dt>
              <dd>Protege o acesso à sua conta.</dd>
            </div>
            <div className="dados-publicos-perfil">
              <dt>
                Nome e @nick <span>Obrigatórios</span>
              </dt>
              <dd>Identificam seu perfil. Amigos podem procurar você pelo @nick.</dd>
            </div>
          </dl>
          <Caminho destino="Sua conta" />
          <p className="dados-publicos-nota">Você pode alterar nome e @nick depois do cadastro.</p>
        </section>

        <section className="dados-publicos-cartao" aria-labelledby="dados-publicos-visibilidade">
          <Cabecalho
            id="dados-publicos-visibilidade"
            icone={IconOlho}
            numero="02"
            titulo="Quem vê sua estante"
          />
          <p className="dados-publicos-padrao">Começa em Amigos</p>
          <p>{visibilidade.resposta}</p>
          <aside className="dados-publicos-destaque" aria-label="Compartilhamento por link">
            <strong>Compartilhou um link?</strong>
            <p>{visibilidade.extra}</p>
          </aside>
          <Caminho destino="Privacidade" />
        </section>

        <section
          className="dados-publicos-cartao dados-publicos-copias"
          aria-labelledby="dados-publicos-copias"
        >
          <Cabecalho
            id="dados-publicos-copias"
            icone={IconBaixar}
            numero="03"
            titulo="Uma cópia com você"
          />
          <p>Escolha a cópia de acordo com o que você quer guardar.</p>
          <div className="dados-publicos-exportacoes">
            <div>
              <span className="dados-publicos-etiqueta">Para restaurar sua estante</span>
              <h4>Exportar estante</h4>
              <p>Guarde suas obras em um arquivo que pode ser importado de volta no Estanty.</p>
            </div>
            <div>
              <span className="dados-publicos-etiqueta">Para consultar seus dados</span>
              <h4>Exportar todos os meus dados</h4>
              <p>
                Uma cópia para leitura com informações como perfil, obras, anotações e mensagens.
                Ela não restaura a estante.
              </p>
            </div>
          </div>
          <p className="dados-publicos-nota">
            Se alguma parte não puder ser exportada, o arquivo informa o que faltou.
          </p>
          <Caminho destino="Seus dados" />
        </section>

        <section
          className="dados-publicos-cartao dados-publicos-exclusao"
          aria-labelledby="dados-publicos-exclusao"
        >
          <Cabecalho
            id="dados-publicos-exclusao"
            icone={IconLixeira}
            numero="04"
            titulo="Encerrar sua conta"
          />
          <p>
            O controle <strong>Apagar minha conta</strong> fica nas configurações da sua conta.
          </p>
          <ol>
            <li>Baixe uma cópia dos seus dados antes de continuar.</li>
            <li>Confira o resumo do que será apagado.</li>
            <li>Confirme com sua senha e seu @nick.</li>
          </ol>
          <p className="dados-publicos-alerta">
            <IconLixeira aria-hidden="true" />A exclusão não pode ser desfeita.
          </p>
          <Caminho destino="Sua conta" />
          <p className="dados-publicos-nota">
            Se a exclusão estiver indisponível ou incompleta, entre em contato com o suporte.
          </p>
        </section>
      </div>

      <section className="dados-publicos-suporte" aria-labelledby="dados-publicos-contato">
        <IconChatBalao aria-hidden="true" />
        <div>
          <h3 id="dados-publicos-contato">Ficou com alguma dúvida?</h3>
          <p>Fale com a gente sobre sua conta ou seus dados.</p>
          <a href={`mailto:${EMAIL_SUPORTE}`}>{EMAIL_SUPORTE}</a>
        </div>
      </section>
    </div>
  );
}
