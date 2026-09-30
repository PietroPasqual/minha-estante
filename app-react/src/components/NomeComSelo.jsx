import { classeDeAcento, estiloDeAcento } from "../lib/paletaPerfil";
import { desenharInsignias, INSIGNIAS_EM_TELA_ESTREITA } from "../lib/insignias";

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
// `tem-acento` redefine `--acento` no elemento, e só nele. Dois
// cards seguidos de autores diferentes recebem cada um o seu, e nenhum
// alcança o vizinho nem a tela em volta — ver o comentário da regra em
// styles/index.css.
export default function NomeComSelo({
  nome,
  titulo,
  cor,
  // Já filtradas por quem chama: o dono passa pelo `insigniasEmUso`
  // (recalcula), quem visita pelo `insigniasGuardadas` (não recalcula).
  // Este componente desenha, não decide.
  insignias = [],
  // `{ emoji, texto }` ou `null`, já filtrado pelo prazo por quem chama
  // (`statusEmUso`). Este componente desenha, não decide.
  status = null,
  // No feed não cabe frase: o card já tem avatar, nome, selo, insígnias,
  // horário e menu. Só o emoji entra, e o texto vai no `title` — quem
  // quiser a frase inteira abre o perfil.
  statusSoEmoji = false,
  className = "",
  classeNome = "",
  // O `#user-name` da estante pública é alvo de CSS (tamanho, caixa
  // alta) e de teste: ele identifica O NOME, e não o par. Por isso a
  // prop desce para o `<span>` de dentro.
  idNome,
  // O @nick, sem a arroba. Só os cabeçalhos de perfil (o do dono e o
  // de quem se visita) passam: é onde o nome de exibição pode não bater
  // com o nick, e a pessoa quer ver os dois. No `empilhado` ele ganha linha própria, entre o nome
  // e o selo.
  nick = null,
}) {
  const estilo = estiloDeAcento(cor);
  const desenhadas = desenharInsignias(insignias);

  return (
    <span className={`nome-com-selo ${classeDeAcento(cor)} ${className}`.trim()} style={estilo}>
      <span className={classeNome} id={idNome}>
        {nome}
      </span>
      {nick && (
        <>
          <span className="sr-only">, </span>
          <span className="selo-nick mono">@{nick}</span>
        </>
      )}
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
      {/* ---------- o emoji sozinho não diz nada a quem ouve ----------
          Um leitor de tela anuncia "🏆" como "troféu" — o nome da
          FIGURA, não o da conquista. Por isso cada insígnia carrega
          `aria-label` com o nome de verdade, e o emoji vira decoração.
          O `title` é o mesmo texto para quem usa o ponteiro.

          O `role="img"` é o que faz o `aria-label` valer num `<span>`:
          sem ele, um elemento genérico com rótulo é ignorado por parte
          dos leitores. */}
      {desenhadas.length > 0 && (
        <span className="selo-insignias">
          {desenhadas.map((i, n) => (
            <span
              key={i.id}
              className={`selo-insignia ${n >= INSIGNIAS_EM_TELA_ESTREITA ? "so-em-tela-larga" : ""}`}
              role="img"
              aria-label={`Insígnia: ${i.nome}`}
              title={`Insígnia: ${i.nome}`}
            >
              <i.Icone />
            </span>
          ))}
        </span>
      )}
      {status && (
        <>
          <span className="sr-only">, </span>
          {/* Um `title` com a frase inteira mesmo quando ela está à
              vista: a 360px o texto é cortado com reticências, e o
              `title` é o que a devolve. */}
          <span
            className={`selo-status ${statusSoEmoji ? "so-emoji" : ""}`}
            title={[status.emoji, status.texto].filter(Boolean).join(" ")}
          >
            {status.emoji && (
              <span className="selo-status-emo" aria-hidden="true">
                {status.emoji}
              </span>
            )}
            {status.texto && !statusSoEmoji && (
              <span className="selo-status-txt">{status.texto}</span>
            )}
            {/* Quando só o emoji aparece, a frase continua existindo
                para quem ouve — o corte é do OLHO, não da informação. */}
            {status.texto && statusSoEmoji && <span className="sr-only">{status.texto}</span>}
          </span>
        </>
      )}
    </span>
  );
}
