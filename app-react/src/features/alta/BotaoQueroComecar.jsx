import { useState } from "react";

// ---------- O botão que leva uma obra do catálogo para a estante ----------
// Nasceu dentro da tira das populares e saiu de lá porque a lista da
// semana passou a precisar dele igual — e "igual" aqui é literal: mesma
// ação, mesmos três estados, mesmos rótulos. Duas cópias viveriam bem por
// uma semana e depois divergiriam no primeiro ajuste de texto, com a
// mesma obra oferecendo dois botões diferentes em duas listas da MESMA
// tela.
//
// Ele é a única porta desta seção, e é por isso que ele carrega os três
// estados em vez de sumir em algum deles:
//
//   fora da estante   ＋ Começar
//   enviando          Adicionando…        (e não aceita segundo toque)
//   já na estante     Abrir na estante
//
// ---------- os rótulos encurtaram, e o motivo é a LINHA ----------
// Eram "＋ Quero começar" e "Abrir na minha estante". Numa tela de
// 390px cada um deles quebrava em duas linhas dentro do botão, cinco
// vezes na mesma rolagem — e a folha tinha uma regra inteira só para a
// segunda linha não sair torta. Tratar o sintoma no CSS não deixa a
// tela boa: o rótulo é que era comprido demais para o lugar.
//
// "＋ Começar" não perde nada: "Começar" é o nome do status para onde a
// obra vai, então o botão diz o DESTINO em vez de repetir a vontade de
// quem toca. O rótulo acessível continua inteiro ("Adicionar X em
// Começar"), que é onde a frase longa ajuda de verdade.
//
// ---------- por que o terceiro estado é um BOTÃO, e não um selo ----------
// Ele era um "Na estante" desabilitado: informação correta e caminho
// nenhum. Quem reconhece a obra na lista e toca nela quer CHEGAR nela —
// e sair da descoberta para procurar a obra na estante à mão é seção,
// aba e rolagem. Desabilitado, o toque não fazia nada e a pessoa tocava
// de novo.
//
// ---------- e por que a espera é estado LOCAL ----------
// A trava de verdade contra o toque dobrado mora na loja (ver
// `adicionarDoCatalogo`), que é onde ela vale para qualquer um que chame
// a ação. Isto aqui é o que a pessoa VÊ: um botão que continua dizendo
// "＋ Começar" depois do toque parece que não funcionou, e convida
// ao segundo. Local ao botão porque a espera é de UM cartão — os outros
// nove continuam clicáveis.
export default function BotaoQueroComecar({ midia, obra, aoAdicionar, aoAbrir, className = "" }) {
  const [enviando, setEnviando] = useState(false);
  const titulo = (midia && midia.titulo) || "";
  const classe = `con-btn${className ? ` ${className}` : ""}`;

  if (obra) {
    return (
      <button
        type="button"
        className={`${classe} ok`}
        onClick={() => aoAbrir(obra)}
        // O rótulo visível é o mesmo em todos os cartões da lista; o
        // acessível diz de qual obra se trata, porque são dez botões com
        // o mesmo texto.
        aria-label={`Abrir ${titulo} na minha estante`}
      >
        Abrir na estante
      </button>
    );
  }

  const adicionar = async () => {
    if (enviando) return;
    setEnviando(true);
    try {
      await aoAdicionar(midia);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <button
      type="button"
      className={classe}
      onClick={adicionar}
      disabled={enviando}
      aria-label={`Adicionar ${titulo} em Começar`}
    >
      {enviando ? "Adicionando…" : "＋ Começar"}
    </button>
  );
}
