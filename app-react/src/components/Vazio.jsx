// ---------- Estado vazio ----------
// O `CardEditorial` sem a imagem, e com a mesma promessa: o vazio diz o
// PRÓXIMO PASSO, com verbo. "Adicione a primeira obra", não "Nada aqui".
//
// ---------- por que dois componentes, e não uma prop ----------
// Eles têm gramáticas visuais diferentes de propósito. O editorial é
// pesado: imagem, rampa escura, tipografia grande — ele existe para
// PARAR o olho, e é caro em altura. O vazio aparece dentro de blocos que
// ainda vão ter conteúdo (um bloco do Perfil, uma aba do social, uma
// busca sem resultado), e ali um cartão de 240px de altura por causa de
// uma lista que ainda não encheu é desproporção, não convite.
//
// Então: borda tracejada, papel, altura curta, e o mesmo verbo. É o
// `.perfil-empty` que já existia, promovido a peça do app inteiro em vez
// de classe de uma folha de feature.
//
// ---------- `acao` não é opcional por acaso ----------
// Um vazio sem próximo passo é um aviso, e aviso é o que este componente
// existe para não ser. Quando não há ação possível (uma busca sem
// resultado, por exemplo), o próximo passo é desfazer o que levou ali —
// "Limpar a busca" —, e isso É uma ação.
export default function Vazio({ titulo, linha, acao, className = "" }) {
  return (
    <div className={`vazio ${className}`.trim()}>
      <p className="vazio-titulo">{titulo}</p>
      {linha && <p className="vazio-linha">{linha}</p>}
      {acao && (
        <button type="button" className="vazio-acao" onClick={acao.onClick}>
          {acao.rotulo}
        </button>
      )}
    </div>
  );
}
