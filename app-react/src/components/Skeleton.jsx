// ---------- Esqueleto de carregamento ----------
// Blocos animados no lugar dos cards enquanto os dados não chegam.
//
// ---------- ele precisa ter a ALTURA do que vai chegar ----------
// Ele era sempre `.skel` de 128px, em qualquer modo. E o card da lista
// mede ~200px, o tile da grade ~319 e a linha do compacto ~32 — as três
// medidas já estão escritas no `contain-intrinsic-size` de cada um,
// porque a estante grande precisa delas para reservar espaço.
//
// Com 128px para tudo, a chegada dos dados EMPURRAVA a página: três
// esqueletos de 128 (384px) davam lugar a três cards de 200 (600px), e
// tudo que estivesse abaixo descia 216px de uma vez. É deslocamento de
// layout com outro nome, e o mais irritante deles — o que acontece
// justamente quando a pessoa já começou a ler.
//
// O modo vem por prop e não da loja: assinar `viewMode` aqui faria o
// esqueleto redesenhar por um campo que ele lê uma vez, e quem o desenha
// já sabe em que modo está.
const ALTURA = { lista: 200, grade: 319, compacto: 32 };
const CAIXA = { lista: "cards", grade: "grade", compacto: "lista-compacta" };

export default function Skeleton({ n = 3, modo = "lista" }) {
  const altura = ALTURA[modo] || ALTURA.lista;
  return (
    <div className={CAIXA[modo] || CAIXA.lista} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div className="skel" key={i} style={{ height: altura }} />
      ))}
    </div>
  );
}
