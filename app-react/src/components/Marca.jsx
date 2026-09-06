// ---------- a marca escrita, num lugar só ----------
// Ela aparece em cinco telas: o cabeçalho do app, a entrada, a
// apresentação e as duas páginas públicas. Até aqui eram cinco cópias do
// mesmo par `<h1>Estanty<span class="bar" /></h1>`, e cinco cópias de
// uma marca é uma marca que vai divergir — basta alguém mexer numa tela
// e não nas outras quatro. É o mesmo motivo de `nomeDeExibicao` ter
// virado helper quando o rodapé do rail passou a mostrar o nome também.
//
// ---------- o que ela desenha ----------
// A assinatura é a pilha: o nome mora na lombada de cima, e embaixo vêm
// os outros dois livros, cada um mais estreito e mais recuado que o de
// cima. É pilha de mesa, e não estante — livro deitado sobre livro
// deitado nunca fica alinhado pela esquerda.
//
// Do ícone vêm a CONTAGEM (três) e as CORES na ordem certa: creme,
// vermelho, creme. O que não vem são as larguras — no `icone.svg` as
// três começam na mesma vertical, e aqui elas afunilam. Foi escolha do
// dono, olhando as duas na tela: reto lia como três réguas empilhadas.
//
// As duas barras são decoração: quem usa leitor de tela ouve "Estanty" e
// mais nada, como antes. As tarjas da lombada são as duas marcas onde
// iria o nome do autor num livro de verdade.
//
// Dentro do app as barras não aparecem em largura NENHUMA (ver
// `#app-view .masthead h1 .bar` no index.css): a pilha inteira custa três
// objetos de altura no cabeçalho de uma tela que se abre todo dia, e
// empurra a primeira obra da estante para fora da primeira dobra. Lá
// vale a lombada com o nome, que continua sendo o desenho e não um
// pedaço dele.
//
// A pilha completa fica na entrada e na apresentação, onde o título é o
// assunto da tela e há espaço de sobra — é onde a marca se apresenta
// inteira.
export default function Marca() {
  return (
    <h1 className="display">
      <span className="lombada">
        <i className="tarja" aria-hidden="true" />
        Estanty
        <i className="tarja" aria-hidden="true" />
      </span>
      <span className="bar bar-meio" aria-hidden="true" />
      <span className="bar bar-fim" aria-hidden="true" />
    </h1>
  );
}
