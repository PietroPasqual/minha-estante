import { useState } from "react";
import {
  IconChatBalao,
  IconGuia,
  IconLivroAberto,
  IconPerfil,
  IconRelogio,
} from "../../components/Icons";
import { EMAIL_SUPORTE, USO_ATUAL } from "../../lib/informacoesPublicas";

const etapas = [
  {
    titulo: "Crie seu perfil",
    icone: IconPerfil,
    texto:
      "Email, senha, nome e @nick são obrigatórios. Se receber um email de confirmação, abra o link para entrar.",
  },
  {
    titulo: "Monte sua estante",
    icone: IconLivroAberto,
    texto: "Adicione sua primeira obra ou importe a lista que você já tem.",
  },
  {
    titulo: "Marque onde parou",
    icone: IconRelogio,
    texto:
      "Atualize o progresso conforme você lê ou assiste. Na próxima vez, continue de onde parou.",
  },
];

const duvidas = [
  {
    id: "importar",
    titulo: "Posso trazer minha lista do AniList ou MyAnimeList?",
    resposta:
      "Sim. Depois de entrar, use Importar lista em Perfil › Configurações › Seus dados. No AniList, informe seu nome de usuário e deixe a lista pública. No MyAnimeList, exporte sua lista e envie o arquivo .xml ou .xml.gz. Confira as obras antes de confirmar a importação.",
  },
  {
    id: "offline",
    titulo: "Preciso de internet para atualizar o progresso?",
    resposta:
      "Depois de abrir sua estante com internet neste aparelho, você pode atualizar o progresso sem conexão. Ao voltar à internet, as alterações são sincronizadas. Criar conta, entrar e importar listas precisam de conexão.",
  },
  { id: "visibilidade" },
  {
    id: "senha",
    titulo: "Esqueci minha senha. Como recupero?",
    resposta:
      "Na tela Entrar, preencha seu email e escolha Enviar link de recuperação. Abra o email para definir uma nova senha. Se ainda estiver confirmando a conta, use Reenviar link de confirmação na mesma tela.",
  },
  {
    id: "demo",
    titulo: "Os exemplos da demonstração vão para minha conta?",
    resposta:
      "Sua conta começa vazia. A demonstração serve para experimentar os controles; os exemplos e as alterações ficam apenas nessa tela e são descartados ao sair dela.",
  },
];

export default function PrimeirosPassos({ visibilidade, aoVerDados }) {
  const [abertas, setAbertas] = useState([]);
  const irPara = (evento, id) => {
    const titulo = evento.currentTarget.closest(".primeiros-passos")?.querySelector(`#${id}`);
    titulo?.focus({ preventScroll: true });
    titulo?.scrollIntoView?.({ block: "start", behavior: "instant" });
  };

  return (
    <div className="primeiros-passos">
      <div className="dados-publicos-resumo primeiros-passos-resumo">
        <div className="dados-publicos-resumo-texto">
          <p className="dados-publicos-etiqueta">Seu começo no Estanty</p>
          <p className="dados-publicos-lead">
            Cada obra.
            <br />
            <span>No seu ritmo.</span>
          </p>
        </div>
        <div className="primeiros-passos-ilustracao" aria-hidden="true">
          <IconLivroAberto />
          <div className="dados-publicos-livros">
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
        <p className="dados-publicos-resumo-desc">
          Mangás, animes, séries, doramas, filmes e livros. Organize sua lista e registre onde
          parou; você lê ou assiste nos serviços que já usa.
        </p>
        <p className="primeiros-passos-gratuito">{USO_ATUAL}</p>
      </div>

      <nav className="dados-publicos-atalhos" aria-label="Ir para um assunto da ajuda">
        <button
          type="button"
          aria-controls="ajuda-comecar"
          onClick={(e) => irPara(e, "ajuda-comecar")}
        >
          <IconGuia aria-hidden="true" />
          Como começar
        </button>
        <button
          type="button"
          aria-controls="ajuda-duvidas"
          onClick={(e) => irPara(e, "ajuda-duvidas")}
        >
          <IconChatBalao aria-hidden="true" />
          Dúvidas comuns
        </button>
      </nav>

      <section aria-labelledby="ajuda-comecar">
        <h3
          id="ajuda-comecar"
          tabIndex={-1}
          className="primeiros-passos-titulo dados-publicos-alvo"
        >
          Sua primeira estante em três passos
        </h3>
        <ol className="primeiros-passos-etapas">
          {etapas.map(({ titulo, texto, icone: Icone }, indice) => (
            <li key={titulo}>
              <div className="primeiros-passos-etapa-topo">
                <span className="dados-publicos-icone">
                  <Icone aria-hidden="true" />
                </span>
                <span className="dados-publicos-numero" aria-hidden="true">
                  0{indice + 1}
                </span>
              </div>
              <h4>{titulo}</h4>
              <p>{texto}</p>
            </li>
          ))}
        </ol>
        <button type="button" className="primeiros-passos-dados" onClick={aoVerDados}>
          Entenda seu cadastro e seus dados<span aria-hidden="true">→</span>
        </button>
      </section>

      <section className="primeiros-passos-duvidas" aria-labelledby="ajuda-duvidas">
        <h3
          id="ajuda-duvidas"
          tabIndex={-1}
          className="primeiros-passos-titulo dados-publicos-alvo"
        >
          Dúvidas comuns
        </h3>
        <p>Abra a pergunta que você quer consultar.</p>
        <div className="primeiros-passos-perguntas">
          {duvidas.map((duvida) => {
            const { id, titulo, resposta, extra } =
              duvida.id === "visibilidade" ? { ...duvida, ...visibilidade } : duvida;
            const aberta = abertas.includes(id);
            return (
              <div className="primeiros-passos-pergunta" key={id}>
                <h4>
                  <button
                    id={`ajuda-pergunta-${id}`}
                    type="button"
                    aria-expanded={aberta}
                    aria-controls={`ajuda-resposta-${id}`}
                    onClick={() =>
                      setAbertas((atuais) =>
                        aberta ? atuais.filter((item) => item !== id) : [...atuais, id]
                      )
                    }
                  >
                    {titulo}
                    <span aria-hidden="true">{aberta ? "−" : "+"}</span>
                  </button>
                </h4>
                <div
                  id={`ajuda-resposta-${id}`}
                  role="region"
                  aria-labelledby={`ajuda-pergunta-${id}`}
                  hidden={!aberta}
                >
                  <p>{resposta}</p>
                  {extra && <p>{extra}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="dados-publicos-suporte" aria-labelledby="ajuda-contato">
        <IconChatBalao aria-hidden="true" />
        <div>
          <h3 id="ajuda-contato">Precisa de uma mão?</h3>
          <p>Fale com a gente sobre o Estanty ou sua conta.</p>
          <a className="btn-primary dados-publicos-email" href={`mailto:${EMAIL_SUPORTE}`}>
            {EMAIL_SUPORTE}
          </a>
        </div>
      </section>
    </div>
  );
}
