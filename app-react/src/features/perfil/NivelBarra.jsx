import { nivelDosTotais } from "../../lib/nivel";

// ---------- O nível do leitor, no cabeçalho do perfil ----------
// O número e a barra andam juntos e moram no Hero, que é onde o resto da
// identidade da pessoa está.
//
// ---------- por que NÃO no StatsCard, que era o pedido ----------
// Porque o StatsCard é desenhado DUAS vezes na mesma tela: um para
// "Anime, séries & filmes" e outro para "Mangá & livros" (ver
// Perfil.jsx). O nível é um número só, da conta inteira — a mesma barra
// apareceria duas vezes dizendo a mesma coisa, e quem visse os dois
// cartões lado a lado teria motivo para achar que são níveis diferentes
// por mídia, que é justamente o que eles NÃO são.
//
// ---------- e por que não é um <Modulo> ----------
// Porque quem liga e desliga isto é o interruptor "Mostrar nível" da
// Privacidade, e não a ordem dos módulos. Dois lugares para esconder a
// mesma coisa dariam o estado impossível "escondido num, visível no
// outro" — e o `ordem_modulos` é lista fechada no banco, então um id
// novo ali custaria mais uma migração para nada.

/**
 * @param {object} props
 * @param {import("../../lib/nivel").Totais|null|undefined} props.totais
 *   Os quatro totais da `estatisticas_publicas`. `null` enquanto a
 *   resposta não chegou OU enquanto a migração não rodou.
 * @param {boolean} [props.mostrar]  o interruptor da Privacidade
 */
export default function NivelBarra({ totais, mostrar = true }) {
  // ---------- três silêncios, e nenhum deles é um erro na tela ----------
  // Sem totais: ou a resposta está no ar, ou o banco ainda não tem as
  // quatro colunas. Desenhar um nível a partir dos dois totais velhos
  // faria uma página de livro valer um capítulo de mangá — número errado
  // é pior que número nenhum, porque no errado a pessoa acredita.
  //
  // Desligado: a pessoa pediu para não mostrar.
  if (!mostrar || !totais) return null;

  const { nivel, xpAtual, xpProximo, progresso } = nivelDosTotais(totais);

  // Nível 1 com zero XP é quem nunca marcou capítulo nenhum. Uma barra
  // vazia embaixo de um "Nível 1" é a tela dizendo "você não fez nada" —
  // e é a primeira coisa que alguém vê ao criar a conta.
  if (nivel === 1 && xpAtual === 0) return null;

  return (
    <div className="perfil-nivel">
      <div className="perfil-nivel-topo">
        <span className="perfil-nivel-num mono">
          {/* O rótulo fica na mesma linha do número e em tamanho menor:
              "Nível" sozinho numa linha custaria altura no Hero, que já é
              o bloco mais alto da tela no celular. */}
          <span className="perfil-nivel-rotulo">Nível</span> {nivel}
        </span>
        <span className="perfil-nivel-falta mono">
          {/* Quanto FALTA, e não quanto já andou: é a pergunta que a
              pessoa faz olhando uma barra. `xpProximo - xpAtual` nunca é
              zero aqui, porque `progresso` 100 só acontece no teto. */}
          faltam {xpProximo - xpAtual} XP
        </span>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progresso}
        aria-valuetext={`Nível ${nivel}, ${xpAtual} de ${xpProximo} XP`}
      >
        <div className="progress-fill" style={{ width: `${progresso}%` }} />
      </div>
    </div>
  );
}
