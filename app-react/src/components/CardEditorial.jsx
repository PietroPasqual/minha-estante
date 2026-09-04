// ---------- Card editorial ----------
// Fundo de imagem, rampa de legibilidade, duas linhas e UMA ação. É o
// cartão grande que abre um bloco, apresenta um destaque ou — o melhor
// uso dos três — desenha o vazio.
//
// ---------- por que o vazio é o caso principal ----------
// Um app de acompanhamento começa vazio para todo mundo, e a primeira
// tela que a pessoa vê é a que decide se ela volta. "Nada aqui" é um
// aviso; um cartão com a arte do produto e um verbo é um convite. É a
// melhor ideia que a referência tinha, e a única que não custa nada
// para copiar: o desenho já existe, muda o texto.
//
// ---------- uma ação, e é regra ----------
// O componente aceita `acao`, no singular. Dois botões num cartão de
// destaque é a forma mais rápida de nenhum dos dois ser apertado — e se
// houver mesmo uma segunda coisa a fazer, ela é do bloco, não do
// cartão, e o lugar dela é o `CabecalhoSecao`.
//
// ---------- e a rampa é a do token ----------
// `--overlay-img`, declarado uma vez no `index.css` e medido contra a
// capa mais clara possível. Escrever um degradê próprio aqui seria a
// segunda rampa do app, com outro alfa, e a divergência aparece na
// primeira capa branca.
export default function CardEditorial({ imagem, titulo, linha, acao, tom = "", className = "" }) {
  return (
    <section className={`card-editorial ${imagem ? "com-fundo" : ""} ${tom} ${className}`.trim()}>
      {imagem && (
        // `loading="lazy"` e dimensões pela caixa (`object-fit: cover`
        // no CSS): o cartão tem altura própria, então a imagem nunca
        // empurra o layout ao chegar. `alt=""` porque a arte é fundo —
        // o que ela mostra já está dito no título logo em cima dela.
        <img className="card-editorial-fundo" src={imagem} alt="" loading="lazy" decoding="async" />
      )}
      {/* A rampa só existe quando há imagem por baixo. Sem ela, o
          degradê escureceria a superfície do cartão e o texto de tinta
          em cima — o token existe para dar legibilidade sobre ARTE, e
          fora disso ele só tira contraste. */}
      {imagem && <div className="card-editorial-rampa" aria-hidden="true" />}
      <div className="card-editorial-txt">
        <h3 className="card-editorial-titulo">{titulo}</h3>
        {linha && <p className="card-editorial-linha">{linha}</p>}
        {acao && (
          <button type="button" className="card-editorial-acao" onClick={acao.onClick}>
            {acao.rotulo}
          </button>
        )}
      </div>
    </section>
  );
}
