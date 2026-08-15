import { useState } from "react";

// ---------- A capa, e o quadrinho que fica no lugar dela ----------
// O `<img>` cru tem um estado que ninguém desenha: quando a URL falha, o
// navegador põe o ícone de imagem rasgada — aquele papel dobrado com um
// risco. O dono fotografou seis deles na estante pública, que é
// justamente a tela que estranhos abrem.
//
// A capa vem de servidor de terceiro (AniList, MangaDex, TMDB, ou uma
// URL colada à mão), então falhar não é exceção: é link que expirou,
// host que bloqueou hotlink, ou a pessoa colando um endereço que já não
// existe. O app não controla nenhum desses.
//
// ---------- e por que estado, e não CSS ----------
// Dava para pôr o quadrinho ATRÁS do `<img>` e deixar a imagem cobri-lo
// quando chegasse — sem JavaScript nenhum. Mas aí o quadrinho continua
// no DOM debaixo de toda capa que carregou, e o leitor de tela de quem
// navega por ali passa a ouvir uma letra solta em cada card.
//
// Com `onError` o que sobra na tela é UM elemento só, e é o certo dos
// dois. O custo é um `useState` por card, que é o mesmo custo que o
// resto do card já tem.
export default function Capa({ url, nome, className = "" }) {
  // ---------- o que se guarda é a URL que falhou, e não um "falhou" ----------
  // Um booleano só valeria enquanto a `url` não mudasse — e quem usa o
  // componente prende o card pelo ID DA OBRA, que é justamente a chave
  // que NÃO muda quando a pessoa troca a capa. O componente não remonta,
  // o booleano fica preso em `true`, e a capa nova nunca chega à tela:
  // corrigir um endereço quebrado passaria a não ter efeito nenhum até
  // recarregar a página.
  //
  // Comparando com a URL, o estado morre sozinho: outra URL é outro
  // endereço, e ele volta a tentar.
  const [urlQueFalhou, setUrlQueFalhou] = useState(null);

  // A inicial é o mesmo desenho do card sem capa nenhuma: quem não tem
  // capa e quem tem uma capa quebrada chegam ao mesmo lugar, que é o
  // ponto — a tela não fica com dois jeitos diferentes de dizer "sem
  // imagem".
  if (!url || urlQueFalhou === url) {
    return (
      <div className={`cover cover-ph display ${className}`} aria-hidden="true">
        {((nome || "?").trim()[0] || "?").toUpperCase()}
      </div>
    );
  }

  return (
    <img
      className={`cover ${className}`}
      src={url}
      alt={nome ? `Capa de ${nome}` : ""}
      loading="lazy"
      decoding="async"
      // `onError` dispara uma vez por URL, e é a URL que fica guardada:
      // trocar a capa da mesma obra volta a tentar, sem depender de o
      // componente remontar.
      onError={() => setUrlQueFalhou(url)}
    />
  );
}
