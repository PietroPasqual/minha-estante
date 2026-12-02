import Card from "../../components/Card";
import { BORDAO, TAGLINE, EXEMPLOS } from "../../lib/apresentacao";
import { comCapaDeExemplo } from "./capasExemplo";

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
// ---------- a frase é o bordão, e a tagline explica ----------
// A vitrine dizia só a tagline. Agora diz o que a recepção diz, na mesma
// ordem: o bordão em cima, maior, e a tagline menor embaixo — quem chega
// direto no login (já entrou neste aparelho) vê a mesma promessa de
// quem passou pela recepção, e não uma versão diferente dela.
//
// ---------- inerte de propósito, e agora de verdade ----------
// Os botões do card chamam a loja (`mudarCap`, `pedirExclusao`...), e
// aqui não há obra nem sessão para eles mexerem.
//
// Eram duas defesas, e faltava a terceira: `pointer-events: none` cobria
// o mouse e o dedo, `aria-hidden` cobria o leitor de tela, e NENHUM DOS
// DOIS cobre o teclado. Medido a 1440 antes desta linha: 22 paradas de
// tabulação nesta tela, 16 delas aqui dentro — quem entra por teclado
// digitava a senha e depois atravessava "Excluir Berserk", "Editar
// Arcane", "Diminuir capítulo" e mais treze botões que não fazem nada,
// dentro de uma região marcada como escondida. Um focável dentro de
// `aria-hidden` é o pior dos dois mundos: o foco vai para um lugar que o
// leitor de tela se recusa a descrever.
//
// `inert` resolve os três de uma vez — tira do foco, do ponteiro e da
// árvore de acessibilidade — e não custa dependência nenhuma. O
// `aria-hidden` fica junto por ser a mesma intenção dita para navegador
// antigo, e agora sem contradição: o que ele esconde deixou de ser
// alcançável.
//
// `inert=""` e não `inert={true}`: o React 18 recusa o booleano num
// atributo que ele não conhece como booleano ("Received `true` for a
// non-boolean attribute") e NÃO escreve nada — a string vazia é a forma
// que chega ao DOM. Medido; o teclado-na-entrada.test.jsx guarda.

export default function VitrineEntrada() {
  return (
    <aside className="auth-vitrine" aria-hidden="true" inert="">
      <p className="auth-vitrine-frase display">{BORDAO}</p>
      <p className="auth-vitrine-tagline">{TAGLINE}</p>
      <div className="auth-vitrine-cards">
        {EXEMPLOS.map((obra) => (
          <Card
            key={obra.id}
            obra={comCapaDeExemplo(obra)}
            confirmando={false}
            novos={0}
            selecionada={false}
          />
        ))}
      </div>
    </aside>
  );
}
