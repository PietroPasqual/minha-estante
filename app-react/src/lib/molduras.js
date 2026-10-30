// ---------- A moldura do avatar ----------
// A segunda coisa que a pessoa escolhe, depois da cor. E a primeira que
// se GANHA: a cor está aberta a todo mundo desde o primeiro dia, a
// moldura pede uma conquista ou uma sequência de leitura.
//
// ---------- por que desenhadas em CSS, e não imagens ----------
// Uma moldura em PNG seria oito arquivos baixados por quem abre um feed
// com oito autores diferentes, e cada um precisaria de duas versões
// (tema claro e escuro) e de uma terceira para tela retina. Em CSS elas
// custam bytes uma vez, no `perfil.css` que já viaja com o perfil, e
// seguem o `--acento` de quem é dono delas sem precisar de variante.
//
// É por isso também que elas são FORMAS e não desenhos: anel, anel
// duplo, serrilha, tracejado. Nada que exija um traço que só imagem
// resolve.
//
// ---------- a lista fechada também mora no banco ----------
// `supabase/perfil-fase-2.sql`, função `moldura_valida`. Os dois lados
// são comparados pelo `lib/listas-e-sql.test.js`, que lê o .sql — uma
// lista duplicada e não conferida vira duas listas diferentes na
// primeira distração.
import { CONQUISTAS, conquistaPorId, progressoDe } from "./conquistas";
import { melhorStreak } from "./streak";

// ---------- o requisito de streak usa a MELHOR, não a atual ----------
// A sequência atual quebra quando a pessoa passa um dia sem ler, e uma
// moldura que sumisse por isso seria uma punição por tirar folga —
// exatamente o contrário do que ela celebra. `melhorStreak` guarda o
// recorde, e recorde não se perde.
//
// É a mesma escolha que o título faz ao se apoiar em conquista: o que
// se ganhou fica ganho, e o que some é o que deixou de ser VERDADE (uma
// obra apagada derruba "Colecionador" porque a estante realmente
// encolheu).
export const MOLDURAS = [
  { id: "anel", nome: "Anel", requisito: { conquista: "primeira-pagina" } },
  // A "Grade" nasceu Pontilhada, e o id ficou — é o que o banco guarda.
  { id: "pontilhada", nome: "Grade", requisito: { conquista: "colecionador" } },
  { id: "tracejada", nome: "Tracejada", requisito: { streak: 7 } },
  { id: "anel-duplo", nome: "Joia", requisito: { conquista: "maratonista" } },
  { id: "serrilha", nome: "Janela", requisito: { conquista: "biblioteca" } },
  { id: "cantos", nome: "Cantos", requisito: { streak: 30 } },
  { id: "brilho", nome: "Neon", requisito: { conquista: "lendario" } },
  { id: "chama", nome: "Chama", requisito: { streak: 100 } },
  // ---------- as duas que vieram de referência ----------
  // O dono mandou capturas do Points Shop do Steam e das decorações do
  // Discord, e pediu duas 1 para 1: a de orelha de gato (a família que
  // aparece em todo pacote de "avatar frame" fofo) e a SHADOW FIRE do
  // Steam, que é o retângulo preto de borda rasgada com brilho roxo.
  //
  // Entraram no fim da lista de propósito: a ordem daqui é a ordem da
  // tela, e as duas são as mais chamativas — quem abre o escolhedor vê
  // primeiro as sóbrias.
  { id: "orelhas", nome: "Orelhas", requisito: { conquista: "coruja" } },
  { id: "sombra", nome: "Sombra", requisito: { conquista: "imortal" } },
  // ---------- a que só se ganha de presente ----------
  // O dono mandou a moldura de dormir do Steam (o céu de lua e estrelas,
  // com quem dorme no canto) e pediu a Kuromi dormindo nela, no
  // quentinho. A Kuromi é personagem registrada da Sanrio, e ele a quer
  // só para si: a Soneca não se ganha por conquista nem por sequência,
  // só por cortesia do painel (`molduras-cedidas.sql`), e não aparece na
  // grade de quem não a tem.
  //
  // E quem dorme nela depende de quem OLHA (ver "o quarto" em
  // MolduraArte.jsx): quem tem a cortesia vê a Kuromi, e todo o resto vê
  // um diabrete original. O id é neutro de propósito — é o que o banco
  // guarda e o que a API devolve a quem visita.
  { id: "soneca", nome: "Soneca", requisito: { cortesia: true } },
  // ---------- a árvore ----------
  // Pedida depois, com o "Cherry Blossoms" da Steam e a foto de uma árvore
  // soltando folhas ao vento como referência. Pede um mês de estante: é a
  // moldura que cresce com o tempo de casa. O banco só a aceita depois de
  // `supabase/moldura-arvore.sql`.
  { id: "arvore", nome: "Árvore", requisito: { conquista: "um-mes-de-estante" } },
  // ---------- o vampiro ----------
  // Pedida com uma moldura gótica de nanquim como referência: morcego no
  // alto, cabelos escorrendo pelos lados, caveiras chorando sangue nos
  // cantos. Pede "Além do horizonte" (5000 entre capítulo, episódio,
  // página e minuto), o degrau seguinte ao da Sombra: as duas mais
  // escuras são as de quem mais leu. O banco só a aceita depois de
  // `supabase/moldura-vampiro.sql`.
  { id: "vampiro", nome: "Vampiro", requisito: { conquista: "alem-do-horizonte" } },
  // ---------- a segunda que só se ganha de presente ----------
  // Pedida com uma decoração do Discord como referência (a Kuromi enrolada
  // num cobertor no canto, e estrelas e flocos de neve em volta), com a
  // Beatrice, de Re:Zero, no lugar dela. A Beatrice também é personagem
  // registrada, e o Inverno segue o caminho da Soneca: só por cortesia do
  // painel, fora da grade de quem não a tem, e quem se enrola depende de
  // quem OLHA (ver "o inverno" em MolduraArte.jsx) — com a cortesia, a
  // Beatrice; sem ela, um ursinho original. O banco só a aceita depois de
  // `supabase/moldura-inverno.sql`.
  { id: "inverno", nome: "Inverno", requisito: { cortesia: true } },
];

export const IDS_DAS_MOLDURAS = MOLDURAS.map((m) => m.id);

/**
 * A moldura de um id, ou `null` para id desconhecido — de um banco à
 * frente do app, ou de alguém escrevendo direto na API.
 *
 * @param {string|null|undefined} id
 */
export const molduraPorId = (id) => MOLDURAS.find((m) => m.id === id) || null;

// ---------- a cortesia do painel ----------
// `supabase/molduras-cedidas.sql`: uma tabela em que só o editor do
// painel escreve, e cada conta lê as próprias linhas. Uma moldura cedida
// vale como liberada, sem conquista nem sequência — é assim que a conta
// de testes do dono vê todas no avatar sem inventar leitura nenhuma.
//
// O parâmetro é opcional e fica por último de propósito: quem não o
// passa (a maior parte do app, e todo quem desenha o perfil de OUTRA
// pessoa) continua com a regra de antes.
/**
 * A pessoa cumpriu o requisito desta moldura — ou ganhou de cortesia?
 *
 * @param {(typeof MOLDURAS)[number]} moldura
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 * @param {string[]|null|undefined} [cedidas] ids cedidos pelo painel
 */
export function molduraLiberada(moldura, stats, leituras, cedidas) {
  if (Array.isArray(cedidas) && cedidas.includes(moldura.id)) return true;
  const { conquista, streak, cortesia } = moldura.requisito;
  // A que só vem de presente não tem outro caminho.
  if (cortesia) return false;
  if (conquista) {
    const c = conquistaPorId(conquista);
    // Conquista que não existe mais: a moldura fica TRANCADA, e não
    // liberada. O lado certo de errar — uma trava que falha aberta não é
    // trava. O `listas-e-sql.test.js` impede que isso aconteça em
    // silêncio.
    //
    // O `!!` em volta do `test` também não é enfeite: cada conquista
    // testa um campo do `stats`, e um campo AUSENTE devolve `undefined`
    // (a "Coruja" pergunta por `leuDeMadrugada`, que só existe depois de
    // a pessoa ter lido alguma coisa). `undefined` é falso para um `if`
    // e não é `false` para quem compara — e foi assim que a moldura nova
    // apareceu como "trancada" num teste e como nada num outro.
    return !!(c && stats && c.test(stats));
  }
  if (streak) return melhorStreak(leituras || []) >= streak;
  return false;
}

/**
 * As molduras que a grade de escolha mostra a ESTA pessoa: todas as que
 * se ganham (liberadas ou trancadas, porque a trancada é o convite), e as
 * de cortesia só para quem as ganhou. Uma moldura de presente trancada
 * na grade seria um convite para algo que não há como conquistar.
 *
 * @param {string[]|null|undefined} [cedidas]
 */
export const moldurasNaGrade = (cedidas) =>
  MOLDURAS.filter(
    (m) => !m.requisito.cortesia || (Array.isArray(cedidas) && cedidas.includes(m.id))
  );

/**
 * Os ids que ESTA pessoa pode usar agora, na ordem do catálogo (do mais
 * fácil ao mais difícil).
 *
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 * @param {string[]|null|undefined} [cedidas]
 * @returns {string[]}
 */
export function moldurasDisponiveis(stats, leituras, cedidas) {
  return MOLDURAS.filter((m) => molduraLiberada(m, stats, leituras, cedidas)).map((m) => m.id);
}

// ---------- uma moldura não sobrevive ao que a justificava ----------
// Mesma regra do `tituloEmUso`, e pelo mesmo motivo: o banco guarda a
// ESCOLHA; o direito de usá-la é recalculado a cada desenho. Apagar
// obras derruba "Colecionador", e com ele a Grade.
//
// ---------- e por que só o DONO vê isso acontecer ----------
// Quem visita não lê `leituras` nem as obras de outra pessoa, então não
// tem como recalcular. Ele vê o valor guardado, e a moldura que deixou
// de valer continua aparecendo para ele até o dono abrir o próprio app.
// É o mesmo efeito colateral que o item 24 do PENDENTE já registra para
// o título — não é defeito novo, é o mesmo.
/**
 * @param {string|null|undefined} id
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 * @param {string[]|null|undefined} [cedidas]
 * @returns {string|null} o id que deve ser desenhado, ou `null`
 */
export function molduraEmUso(id, stats, leituras, cedidas) {
  const m = molduraPorId(id);
  if (!m) return null;
  return molduraLiberada(m, stats, leituras, cedidas) ? m.id : null;
}

/**
 * O que falta para liberar. Devolve `{ atual, alvo, pct }` quando dá
 * para medir, e `null` quando o requisito é de sim-ou-não (uma conquista
 * sem campo de progresso, como "deu nota 10 a alguma obra").
 *
 * @param {(typeof MOLDURAS)[number]} moldura
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 */
export function progressoDaMoldura(moldura, stats, leituras) {
  const { conquista, streak } = moldura.requisito;
  if (streak) {
    const atual = melhorStreak(leituras || []);
    return {
      atual: Math.min(atual, streak),
      alvo: streak,
      pct: Math.max(0, Math.min(100, Math.round((atual / streak) * 100))),
    };
  }
  const c = conquistaPorId(conquista);
  return c && stats ? progressoDe(c, stats) : null;
}

/**
 * A frase que diz como se ganha. Sai da descrição da própria conquista
 * quando há uma — duas redações da mesma exigência divergiriam, e a da
 * conquista é a que a pessoa já leu na tela de estatísticas.
 *
 * @param {(typeof MOLDURAS)[number]} moldura
 */
export function requisitoEmTexto(moldura) {
  const { conquista, streak, cortesia } = moldura.requisito;
  if (cortesia) return "Só de presente";
  if (streak) return `${streak} dias seguidos de leitura`;
  const c = conquistaPorId(conquista);
  // O nome sozinho ("Conquista: Coruja") não diz o que fazer; a
  // descrição é o objetivo, e é ela que transforma o cadeado em meta.
  return c ? `${c.nome}: ${c.desc}` : "Requisito indisponível";
}

// Só para o teste-gêmeo: garante que todo requisito de conquista aponta
// para uma que existe. Um id errado aqui trancaria a moldura para
// sempre, em silêncio.
export const CONQUISTAS_EXIGIDAS = MOLDURAS.map((m) => m.requisito.conquista).filter(Boolean);
export const TODAS_AS_CONQUISTAS = CONQUISTAS.map((c) => c.id);
