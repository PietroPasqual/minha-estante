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
//   fora da estante   ＋ Fila
//   enviando          Adicionando…        (e não aceita segundo toque)
//   já na estante     Ver na estante
//
// ---------- "Ver na estante", que é como o app já chama esse lugar ----------
// Era "Abrir na estante", e ele quebrava em duas linhas dentro do cartão
// da tira das populares — o mais estreito dos três lugares onde este
// botão aparece.
//
// A saída não foi inventar um rótulo curto: "Ver na estante" é a frase
// que o app JÁ usa para este destino, no aviso de obra adicionada
// (`estanteSlice.js`), na camada de busca e no sorteio. Três telas
// mandavam para a estante com essas palavras, e a quarta dizia outras.
//
// ---------- os rótulos encurtaram, e o motivo é a LINHA ----------
// Eram "＋ Quero começar" e "Abrir na minha estante". Numa tela de
// 390px cada um deles quebrava em duas linhas dentro do botão, cinco
// vezes na mesma rolagem — e a folha tinha uma regra inteira só para a
// segunda linha não sair torta. Tratar o sintoma no CSS não deixa a
// tela boa: o rótulo é que era comprido demais para o lugar.
//
// "＋ Começar" não perdia nada: "Começar" era o nome do status para onde
// a obra vai, então o botão dizia o DESTINO em vez de repetir a vontade
// de quem toca. O status passou a se chamar "Fila" (STATUS em
// lib/helpers.js) e o botão foi junto — "＋ Fila" —, pelo mesmo motivo:
// é o nome da aba onde a obra vai estar. O rótulo acessível continua
// inteiro ("Adicionar X na Fila"), que é onde a frase longa ajuda de
// verdade.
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
// "＋ Fila" depois do toque parece que não funcionou, e convida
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
        Ver na estante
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

  // ---------- filme: "Já assisti" ao lado do "＋ Fila" ----------
  // Filme se cataloga depois de visto, e não minuto a minuto. Mandar para
  // a Fila e depois mudar para Finalizado eram dois passos para dizer uma
  // coisa só.
  const ehFilme = midia && midia.tipo === "filme";
  const jaVi = async () => {
    if (enviando) return;
    setEnviando(true);
    try {
      await aoAdicionar(midia, { jaVisto: true });
    } finally {
      setEnviando(false);
    }
  };

  const fila = (
    <button
      type="button"
      className={classe}
      onClick={adicionar}
      disabled={enviando}
      aria-label={`Adicionar ${titulo} na Fila`}
    >
      {enviando ? "Adicionando…" : "＋ Fila"}
    </button>
  );
  if (!ehFilme) return fila;
  return (
    <span className="botoes-catalogo">
      {fila}
      <button
        type="button"
        className={classe}
        onClick={jaVi}
        disabled={enviando}
        aria-label={`Marcar ${titulo} como já assistido`}
      >
        ✓ Já assisti
      </button>
    </span>
  );
}
