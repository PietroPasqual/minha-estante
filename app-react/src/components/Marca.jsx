// ---------- a marca escrita, num lugar só ----------
// Ela aparece em cinco telas: o cabeçalho do app, a entrada, a
// apresentação e as duas páginas públicas. Até aqui eram cinco cópias do
// mesmo par `<h1>Estanty<span class="bar" /></h1>`, e cinco cópias de
// uma marca é uma marca que vai divergir — basta alguém mexer numa tela
// e não nas outras quatro. É o mesmo motivo de `nomeDeExibicao` ter
// virado helper quando o rodapé do rail passou a mostrar o nome também.
//
// ---------- o que ela desenha ----------
// A assinatura é a pilha do ícone, esticada até caber a palavra: o nome
// mora na lombada de cima, e embaixo vêm os outros dois livros. As
// proporções são as do `public/icone.svg`, na mesma ordem e começando na
// mesma vertical — cheia, curta (78%), cheia — para o ícone e o topo do
// app serem o MESMO objeto em dois tamanhos, que é o que faltava.
//
// As duas barras são decoração: quem usa leitor de tela ouve "Estanty" e
// mais nada, como antes. As tarjas da lombada são as duas marcas onde
// iria o nome do autor num livro de verdade.
//
// As barras somem no celular e no telefone deitado (ver
// `#app-view .masthead h1 .bar` no index.css): numa faixa de 56px a
// pilha não cabe, e o que sobra — a lombada com o nome dentro — continua
// sendo o desenho, não um pedaço dele.
export default function Marca() {
  return (
    <h1 className="display">
      <span className="lombada">
        <i className="tarja" aria-hidden="true" />
        Estanty
        <i className="tarja" aria-hidden="true" />
      </span>
      <span className="bar bar-curta" aria-hidden="true" />
      <span className="bar" aria-hidden="true" />
    </h1>
  );
}
