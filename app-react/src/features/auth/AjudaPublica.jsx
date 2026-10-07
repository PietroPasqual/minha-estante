import Modal from "../../components/Modal";
import { GUIA } from "../../lib/guia";
import "./publico.css";

const perguntas = [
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
  {
    titulo: "Quem pode ver minha estante?",
    resposta: GUIA.find((item) => item.nome === "Quem vê sua estante").desc,
    extra:
      "Se você ativar a estante pública ou compartilhar uma lista por link, quem receber esse link poderá ver o conteúdo sem entrar. O link da estante pública pode ser desativado ou renovado em Perfil › Configurações › Privacidade.",
  },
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
];

export default function AjudaPublica({ aoFechar }) {
  return (
    <Modal rotulo="Ajuda do Estanty" className="ajuda-publica" onClose={aoFechar}>
      <div className="ajuda-publica-topo">
        <h2 className="display">Ajuda</h2>
        <button type="button" className="btn-ghost" onClick={aoFechar}>
          Fechar ajuda
        </button>
      </div>
      <p className="ajuda-publica-sub">Conheça os primeiros passos antes de criar sua estante.</p>
      {perguntas.map(({ titulo, resposta, extra }) => (
        <section className="ajuda-publica-pergunta" key={titulo}>
          <h3>{titulo}</h3>
          <p>{resposta}</p>
          {extra && <p>{extra}</p>}
        </section>
      ))}
    </Modal>
  );
}
