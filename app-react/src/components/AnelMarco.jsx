import { progressoDoMarco } from "../lib/marcos";

// ---------- O anel do próximo marco ----------
// Ele envolve a chama da sequência e mostra o quanto falta para o
// próximo degrau (10, 25, 50, 100…).
//
// ---------- por que ele existe, e não é enfeite ----------
// O "faltam X para o próximo marco" JÁ existia — dentro do atributo
// `title` do selo do cabeçalho. `title` é tooltip: aparece ao pousar o
// mouse, e no celular NÃO APARECE NUNCA. Ou seja, a informação existia e
// era inalcançável justamente no aparelho em que este app mais é usado.
//
// O anel a traz para a tela, no Perfil, sem ocupar linha nova: ele mora
// no espaço que a chama já ocupava.
//
// ---------- por que anel, e não mais uma barra ----------
// A barra da sequência é comprida e quer largura; o cartão do Perfil no
// PC agora é uma coluna de duas. Anel é quadrado — cabe onde a barra não
// caberia, e é a forma que diz "progresso rumo a um alvo" sem precisar
// de rótulo.
//
// E ele nasce do tamanho da CHAMA, não do cartão: por isso não incha no
// celular, onde o Perfil é uma coluna estreita. Um anel dimensionado
// pelo cartão precisaria de tamanho por faixa de largura; este não.
//
// ---------- a matemática mora no lib ----------
// `progressoDoMarco` é pura e testada. Aqui só há desenho: o
// `stroke-dasharray` é a volta inteira e o `stroke-dashoffset` é o
// quanto dela fica apagado.
const RAIO = 20;
const VOLTA = 2 * Math.PI * RAIO;

export default function AnelMarco({ dias, children }) {
  const { ate, faltam, fracao } = progressoDoMarco(dias);

  return (
    <span className="anel-marco">
      {/* `role="img"` com rótulo: o anel é a ÚNICA fonte desta informação
          na tela, então ela precisa chegar a quem não o vê. O texto diz o
          que falta, que é a pergunta — "73% do degrau" não é. */}
      <svg
        className="anel-marco-svg"
        viewBox="0 0 48 48"
        role="img"
        aria-label={
          faltam === 1
            ? `Falta 1 dia para o marco de ${ate} dias`
            : `Faltam ${faltam} dias para o marco de ${ate} dias`
        }
      >
        {/* a trilha inteira, apagada, para o anel ter forma mesmo em zero */}
        <circle className="anel-trilha" cx="24" cy="24" r={RAIO} />
        <circle
          className="anel-feito"
          cx="24"
          cy="24"
          r={RAIO}
          strokeDasharray={VOLTA}
          strokeDashoffset={VOLTA * (1 - fracao)}
        />
      </svg>
      <span className="anel-miolo">{children}</span>
    </span>
  );
}
