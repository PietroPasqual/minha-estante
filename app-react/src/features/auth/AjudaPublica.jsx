import { useEffect, useRef, useState } from "react";
import Modal from "../../components/Modal";
import { GUIA } from "../../lib/guia";
import { EMAIL_SUPORTE, USO_ATUAL } from "../../lib/informacoesPublicas";
import "./publico.css";

const quemPodeVer = {
  titulo: "Quem pode ver minha estante?",
  resposta: GUIA.find((item) => item.nome === "Quem vê sua estante").desc,
  extra:
    "Se você ativar a estante pública ou compartilhar uma lista por link, quem receber esse link poderá ver o conteúdo sem entrar. O link da estante pública pode ser desativado ou renovado em Perfil › Configurações › Privacidade.",
};
const contato = {
  titulo: "Como falo com o suporte?",
  resposta: "Envie suas dúvidas ou pedidos sobre sua conta para:",
  email: EMAIL_SUPORTE,
};

const perguntas = [
  { titulo: "O Estanty é gratuito?", resposta: USO_ATUAL },
  {
    titulo: "O que posso guardar no Estanty?",
    resposta:
      "Mangás, animes, séries, doramas, filmes e livros. O Estanty organiza sua lista e registra onde você parou; você lê ou assiste nos serviços que já usa.",
  },
  {
    titulo: "Como começo minha estante?",
    resposta:
      "Crie sua conta preenchendo email, senha, nome de usuário e @nick. Se receber um link de confirmação, abra-o para entrar. Depois, adicione sua primeira obra ou importe uma lista. Nome e @nick são obrigatórios no cadastro; você pode alterá-los depois, em Perfil › Configurações.",
  },
  {
    titulo: "Posso trazer minha lista do AniList ou MyAnimeList?",
    resposta:
      "Sim. Depois de entrar, use Importar lista em Perfil › Configurações › Seus dados. No AniList, informe seu nome de usuário e deixe a lista pública. No MyAnimeList, exporte sua lista e envie o arquivo .xml ou .xml.gz. Confira as obras antes de confirmar a importação.",
  },
  {
    titulo: "Preciso de internet para atualizar o progresso?",
    resposta:
      "Depois de abrir sua estante com internet neste aparelho, você pode atualizar o progresso sem conexão. Ao voltar à internet, as alterações são sincronizadas. Criar conta, entrar e importar listas precisam de conexão.",
  },
  quemPodeVer,
  {
    titulo: "Esqueci minha senha. Como recupero?",
    resposta:
      "Na tela Entrar, preencha seu email e escolha Enviar link de recuperação. Abra o email para definir uma nova senha. Se ainda estiver confirmando a conta, use Reenviar link de confirmação na mesma tela.",
  },
  {
    titulo: "Os exemplos da demonstração vão para minha conta?",
    resposta:
      "Sua conta começa vazia. A demonstração serve para experimentar os controles; os exemplos e as alterações ficam apenas nessa tela e são descartados ao sair dela.",
  },
  contato,
];

const perguntasDosDados = [
  {
    titulo: "Para que servem os dados do cadastro?",
    resposta:
      "O email é usado para entrar, confirmar a conta e recuperar a senha. Nome de usuário e @nick identificam seu perfil; amigos podem procurar você pelo @nick. Nome e @nick são obrigatórios e podem ser alterados em Perfil › Configurações › Sua conta.",
  },
  quemPodeVer,
  {
    titulo: "Posso baixar uma cópia dos meus dados?",
    resposta:
      "Em Perfil › Configurações › Seus dados, use Exportar todos os meus dados. O arquivo reúne informações da conta, como perfil, obras, anotações e mensagens. Se alguma parte não puder ser exportada, o próprio arquivo informa o que faltou.",
    extra:
      "Para guardar uma cópia que você possa importar de volta, escolha Exportar estante. A exportação de todos os dados é uma cópia para leitura e não serve para restaurar a estante.",
  },
  {
    titulo: "Como apago minha conta?",
    resposta:
      "Entre em Perfil › Configurações › Sua conta e procure Apagar minha conta. O app mostra um resumo do que será apagado e pede sua senha e seu @nick para confirmar. Você pode baixar seus dados antes de continuar. A exclusão não pode ser desfeita.",
    extra:
      "Se o app informar que a exclusão está indisponível ou incompleta, entre em contato com o suporte.",
  },
  contato,
];

export default function AjudaPublica({ aoFechar, secaoInicial = "ajuda" }) {
  const [secao, setSecao] = useState(secaoInicial);
  const titulo = useRef(null);
  // O título anuncia a seção escolhida e põe seu começo na tela. O
  // Modal continua prendendo o Tab; o botão que abriu a ajuda fica
  // guardado na PortaDeEntrada para receber o foco ao fechar.
  useEffect(() => {
    titulo.current?.focus();
    titulo.current?.scrollIntoView?.({ block: "nearest" });
  }, [secao]);
  const dados = secao === "dados";
  return (
    <Modal rotulo="Ajuda do Estanty" className="ajuda-publica" onClose={aoFechar}>
      <div className="ajuda-publica-topo">
        <h2 className="display" tabIndex={-1} ref={titulo}>
          {dados ? "Seus dados no Estanty" : "Ajuda"}
        </h2>
        <button type="button" className="btn-ghost" onClick={aoFechar}>
          Fechar ajuda
        </button>
      </div>
      <div className="ajuda-publica-abas" role="group" aria-label="Assuntos da ajuda">
        {[
          ["ajuda", "Primeiros passos"],
          ["dados", "Seus dados"],
        ].map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            className="btn-ghost"
            aria-pressed={secao === id}
            onClick={() => setSecao(id)}
          >
            {rotulo}
          </button>
        ))}
      </div>
      <p className="ajuda-publica-sub">
        {dados
          ? "Veja como os dados do cadastro identificam você e onde controlar sua estante."
          : "Conheça os primeiros passos antes de criar sua estante."}
      </p>
      {(dados ? perguntasDosDados : perguntas).map(({ titulo, resposta, extra, email }) => (
        <section className="ajuda-publica-pergunta" key={titulo}>
          <h3>{titulo}</h3>
          <p>{resposta}</p>
          {extra && <p>{extra}</p>}
          {email && (
            <p>
              <a className="link-btn" href={`mailto:${email}`}>
                {email}
              </a>
            </p>
          )}
        </section>
      ))}
    </Modal>
  );
}
