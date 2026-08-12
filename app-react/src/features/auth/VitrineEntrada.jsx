import Card from "../../components/Card";
import { TAGLINE } from "../../lib/apresentacao";

// ---------- O lado direito da entrada, no PC ----------
// A tela de entrada era um cartão de 420px no meio de um monitor: 90% de
// papel vazio. Este é o outro lado.
//
// ---------- por que um CARD, e não capas nem lista de recursos ----------
// Capas decorativas exigiriam empacotar arte de obra alheia como
// material de divulgação — e o app não tem catálogo nenhum para mostrar
// antes do login, então seriam retângulos falsos.
//
// A lista de recursos já existe, e no lugar certo: a Apresentação
// (features/auth/Apresentacao.jsx), que é o que quem NUNCA entrou vê. Em
// #auth-view ela seria anúncio repetido para quem só quer digitar a
// senha.
//
// Sobra o produto. A promessa do app inteiro — e a descrição do site no
// Google — é "marque o capítulo e o episódio": é o stepper do card, e o
// card é o objeto que a pessoa vai olhar todo dia. Mostrar o COMPONENTE
// de verdade, e não um desenho dele, tem três consequências boas de
// graça: acompanha o tema claro/escuro sozinho, não custa byte de
// imagem, e não envelhece — uma captura de tela mentiria no dia seguinte
// a qualquer mudança no card.
//
// Dois, e não um: um mangá com CAP. e uma série com EP. dizem, sem
// texto, que os dois cabem na mesma estante.
//
// ---------- inerte de propósito ----------
// Os botões do card chamam a loja (`mudarCap`, `pedirExclusao`...), e
// aqui não há obra nem sessão para eles mexerem. `pointer-events: none`
// no CSS impede o toque, e `aria-hidden` tira do caminho de quem usa
// leitor de tela: para essa pessoa o que importa nesta tela é o
// formulário, e um card que não faz nada seria só ruído.
const AGORA = new Date().toISOString();

const EXEMPLOS = [
  {
    id: "vitrine-manga",
    user_id: "vitrine",
    name: "Berserk",
    tipo: "manga",
    chapter: 212,
    last_chapter: 364,
    status: "lendo",
    favorite: true,
    rating: 10,
    tags: ["ação", "sobrenatural"],
    created_at: AGORA,
    updated_at: AGORA,
  },
  {
    id: "vitrine-serie",
    user_id: "vitrine",
    name: "Arcane",
    tipo: "serie",
    chapter: 9,
    last_chapter: 9,
    temporada: 2,
    status: "finalizado",
    rating: 9,
    tags: ["animação"],
    created_at: AGORA,
    updated_at: AGORA,
  },
];

export default function VitrineEntrada() {
  return (
    <aside className="auth-vitrine" aria-hidden="true">
      <p className="auth-vitrine-frase display">{TAGLINE}</p>
      <div className="auth-vitrine-cards">
        {EXEMPLOS.map((obra) => (
          <Card key={obra.id} obra={obra} confirmando={false} novos={0} selecionada={false} />
        ))}
      </div>
    </aside>
  );
}
