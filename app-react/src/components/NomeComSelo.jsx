import { estiloDeDestaque } from "../lib/paletaPerfil";

// ---------- O nome de alguém, com o título escolhido por ela ----------
// O título saiu do cabeçalho do próprio dono e passou a aparecer ao lado
// do nome em toda a aba Social. Esta peça é esse par num lugar só,
// porque ele aparece em seis telas (feed, comentários, amigos,
// sugestões, ranking, perfil) e as seis têm de ler igual.
//
// ---------- o leitor de tela ouve "Ana, Maratonista" ----------
// E não "Ana selo Maratonista", nem "Ana Maratonista" grudado. Quem faz
// isso é a vírgula escondida entre os dois: na tela quem separa é o
// espaço e a borda do selo, mas nada disso vira pausa em voz alta.
//
// O selo NÃO é `aria-hidden` nem tem rótulo próprio: ele é parte do
// nome, e anunciá-lo separado seria dizer "botão, Ana" e depois, num
// pulo de foco, "Maratonista" — sem ninguém saber de quem.
//
// ---------- sem título escolhido, não sai nada ----------
// E é decisão: o padrão "Leitor" repetido em cada card do feed vira
// ruído que não distingue ninguém de ninguém. No PERFIL o padrão
// continua como sempre foi.
//
// ---------- a cor fica presa a ESTE nome ----------
// `tem-destaque` redefine `--destaque` no elemento, e só nele. Dois
// cards seguidos de autores diferentes recebem cada um o seu, e nenhum
// alcança o vizinho nem a tela em volta — ver o comentário da regra em
// styles/index.css.
export default function NomeComSelo({
  nome,
  titulo,
  cor,
  className = "",
  classeNome = "",
  // O `#user-name` da estante pública é alvo de CSS (tamanho, caixa
  // alta) e de teste: ele identifica O NOME, e não o par. Por isso a
  // prop desce para o `<span>` de dentro.
  idNome,
}) {
  const estilo = estiloDeDestaque(cor);

  return (
    <span
      className={`nome-com-selo ${estilo ? "tem-destaque" : ""} ${className}`.trim()}
      style={estilo}
    >
      <span className={classeNome} id={idNome}>
        {nome}
      </span>
      {titulo && (
        <>
          <span className="sr-only">, </span>
          {/* `title` porque a 360px o selo pode ser cortado com
              reticências: o texto continua inteiro para quem ouve, e
              volta inteiro para quem passa o ponteiro. */}
          <span className="selo-titulo" title={titulo}>
            {titulo}
          </span>
        </>
      )}
    </span>
  );
}
