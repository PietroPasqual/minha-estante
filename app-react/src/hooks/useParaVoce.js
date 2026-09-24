import { useEffect, useMemo, useState } from "react";
import {
  esperaDoAniList,
  parecidasCom,
  popularesPorGenero,
  popularesPorGeneroTmdb,
} from "../services/capitulosService";
import { idsDoAniList } from "../services/midiasService";
import {
  diversificar,
  FONTE_DO_TIPO,
  generoNaFonteDe,
  generosDoTipo,
  generosParaVoce,
  sementesParaVoce,
  TIPO_PADRAO,
  tiposParaVoce,
} from "../lib/gostos";
import { indiceDaEstante } from "../lib/vinculoCatalogo";

// Quantos candidatos pedir de cada consulta. Não cresce mais a cada
// "trocar": quem quer outra lista recebe outra PÁGINA (ver `rodada`),
// que traz obras que a tela ainda não mostrou, em vez de um lote maior
// da mesma resposta.
const POR_VEZ = 12;

// Quantos gêneros da estante ficam disponíveis para ESCOLHER (não para
// consultar). Cada tipo pega daqui os que a fonte dele entende, e dois
// viram consulta — ver `generosDoTipo`. Oito é fundo de ranking: abaixo
// disso a estante já não está falando de gosto, e o custo de carregar a
// lista maior é zero, porque ela não vira requisição.
const TETO_DO_RANKING = 8;

// ---------- "Para você", montado de peças que já existiam ----------
// Duas perguntas diferentes, feitas ao mesmo tempo, e cada uma com a
// frase que a explica:
//
//   1. SEMENTE — "quem gostou de Berserk também gostou de...". Sai das
//      obras que VOCÊ avaliou bem (`sementesParaVoce`), e é o sinal mais
//      forte que este app tem: gênero cabe em qualquer coisa, e uma obra
//      que você deu 9 não. Depende de vínculo com o catálogo, porque é
//      dele que sai o id que o AniList entende (`idsDoAniList`).
//   2. GÊNERO — "populares de Fantasia". É o que sobra quando não há
//      obra avaliada com vínculo, e continua valendo para os tipos que
//      não têm semente (série, dorama e filme vêm do TMDB, que responde
//      por gênero).
//
// As duas viram uma lista só: `diversificar` intercala, e o corte de
// franquia impede que a seção vire uma prateleira só.
//
// Cada tipo pergunta a QUEM O COBRE (ver `FONTE_DO_TIPO`): mangá, anime
// e livro ao AniList; série, dorama e filme ao TMDB. Era essa a razão de
// série e filme ficarem fora da recomendação inteira até aqui — não
// havia fonte honesta para eles, e pedir ANIME ao AniList para
// recomendar "série" traria anime com rótulo errado.
//
// O motivo e o TIPO viajam colados no item desde a consulta: é o que
// impede a frase (e a unidade — capítulo, episódio, minuto) de descrever
// uma coisa enquanto o card mostra outra.

// ---------- cada consulta cai sozinha, e a queda é REGISTRADA ----------
// Engolir a falha em silêncio apagaria o sinal dela: "tudo falhou" e
// "não sobrou nada" virariam a mesma coisa na tela, e ela diria "você já
// viu tudo" quando na verdade o catálogo não respondeu.
const protegida = (promessa) =>
  promessa.then(
    (itens) => ({ itens, caiu: false }),
    () => ({ itens: [], caiu: true })
  );

// Uma consulta por semente, e só depois de saber o id de cada uma.
async function candidatosDeSemente(sementes, quantos, pagina) {
  if (!sementes.length) return [];

  // Uma ida ao banco para todas as sementes, e não uma por obra. Se ela
  // falhar, esta família inteira cai — mas só ela: a recomendação por
  // gênero não depende de vínculo nenhum e segue de pé.
  const ids = await idsDoAniList(sementes.map((s) => s.obra.midia_id)).catch(() => null);
  if (!ids) return [{ itens: [], caiu: true }];

  const uteis = sementes
    .map((s) => ({ ...s, anilistId: ids.get(s.obra.midia_id), tipo: s.obra.tipo || "manga" }))
    // Semente só existe onde o AniList responde: o TMDB tem a rota de
    // recomendação dele, mas ela ainda não passa pela Edge Function —
    // série e filme continuam pelo gênero, que já os cobre.
    .filter((s) => s.anilistId && FONTE_DO_TIPO[s.tipo] === "anilist");

  return Promise.all(
    uteis.map((s) =>
      // Protegida UMA A UMA: o id externo do catálogo pode estar velho ou
      // errado (ele vem de fontes variadas), e o AniList responde 404 a
      // `Media(id:)` que não existe. Sem esta rede, um id ruim derrubava
      // a seção INTEIRA — inclusive as sugestões por gênero, que estavam
      // boas. É a mesma regra que a tela já segue entre as listas: uma
      // que cai não leva as outras.
      protegida(
        parecidasCom(s.anilistId, s.tipo, quantos, pagina).then((lista) =>
          lista.map((sug) => ({ sug, motivo: s.motivo, tipo: s.tipo, base: "semente" }))
        )
      )
    )
  );
}

// A consulta por gênero, na fonte que cobre aquele tipo. Só chega aqui
// gênero que a fonte conhece — quem filtra é o `generosDoTipo`, e o
// `generoNaFonteDe` é a mesma pergunta feita nos dois lugares.
async function porFonteDoTipo(genero, tipo, quantos, pagina) {
  const alvo = generoNaFonteDe(genero, tipo);
  if (alvo == null) return [];
  return FONTE_DO_TIPO[tipo] === "tmdb"
    ? popularesPorGeneroTmdb(alvo, tipo, quantos, pagina)
    : popularesPorGenero(alvo, tipo, quantos, pagina);
}

// ---------- as combinações que REALMENTE dá para perguntar ----------
// Cada tipo desce o ranking até achar os gêneros que a fonte dele
// entende (ver `generosDoTipo`). Antes os dois primeiros do ranking iam
// para todos os tipos, e uma estante de mangá — que ranqueia
// "Sobrenatural", "Psicológico", "Cotidiano" — não perguntava nada ao
// TMDB: série e filme apareciam nas fichinhas e voltavam vazios.
export function combinacoesParaVoce(ranking, tipos) {
  return (tipos || []).flatMap((tipo) => generosDoTipo(ranking, tipo).map((g) => ({ g, tipo })));
}

async function candidatosDeGenero(combinacoes, quantos, pagina) {
  return Promise.all(
    combinacoes.map(({ g, tipo }) =>
      // Uma combinação que falha não leva as outras: um gênero que o
      // catálogo recusa deixa os outros de pé.
      protegida(
        porFonteDoTipo(g.genero, tipo, quantos, pagina).then((lista) =>
          lista.map((sug) => ({ sug, motivo: g.motivo, genero: g.genero, tipo, base: g.base }))
        )
      )
    )
  );
}

export function useParaVoce({
  obras,
  escolhidos,
  dispensadas,
  filtroTipo,
  tipoPreferido,
  esperandoEstante = false,
}) {
  // `escolhidos` chega do armazenamento como array NOVO a cada leitura, e
  // a referência trocada refaria as consultas ao catálogo sem nada ter
  // mudado. A chave de texto é o que a memória compara.
  const chaveEscolhidos = (escolhidos || []).join("|");
  const generos = useMemo(
    () => generosParaVoce(obras, escolhidos, TETO_DO_RANKING),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [obras, chaveEscolhidos]
  );
  // Quem marcou um gênero à mão em geral não tem estante — e sem estante
  // não há tipo para ler NELA. A escolha viraria um convite que não liga
  // nada, então cai no tipo padrão. Em qualquer caso o critério é a
  // ESTANTE inteira — todas as obras que a pessoa tem, e não um recorte
  // de favoritadas.
  const escolheuAMao = generos.length > 0 && generos[0].base === "escolhido";
  const tipos = useMemo(() => {
    if (tipoPreferido) return [tipoPreferido];
    const daEstante = tiposParaVoce(obras);
    if (daEstante.length) return daEstante;
    return escolheuAMao ? [TIPO_PADRAO] : [];
  }, [obras, tipoPreferido, escolheuAMao]);
  // O filtro é validado AQUI, contra os tipos que a própria estante tem
  // agora — e não por quem chama. Um tipo que a pessoa filtrou e que
  // sumiu da estante (a última obra dele foi apagada) não pode deixar a
  // seção presa numa aba vazia para sempre.
  const filtroValido = filtroTipo && tipos.includes(filtroTipo) ? filtroTipo : null;

  // O que dá para perguntar, tipo a tipo. É daqui que sai a consulta E a
  // chave da pergunta: se a chave falasse do ranking inteiro, dois
  // rankings diferentes que geram as MESMAS perguntas refariam tudo.
  const combinacoes = useMemo(() => combinacoesParaVoce(generos, tipos), [generos, tipos]);

  const [resposta, setResposta] = useState(null);
  // ---------- a rodada: o que faz "Trocar sugestões" trocar ----------
  // Ela gira as sementes (outras obras suas viram a pergunta) e avança a
  // página do catálogo (outras obras voltam como resposta). É por isso
  // que trocar traz lista nova de verdade, e não a mesma resposta
  // guardada há 24h: página diferente é chave de cache diferente.
  //
  // `tentativa` existe ao lado dela para o caso da FALHA de rede: ali
  // nada mudou na pergunta, e sem um contador que sempre soma, apertar
  // "Tentar novamente" não refaria consulta nenhuma.
  const chaveDaPergunta = `${combinacoes
    .map(({ g, tipo }) => `${tipo}:${g.genero}`)
    .join(",")}|${tipos.join(",")}`;
  const [pedido, setPedido] = useState({ chave: chaveDaPergunta, rodada: 0, tentativa: 0 });
  const mesmaPergunta = pedido.chave === chaveDaPergunta;
  const rodada = mesmaPergunta ? pedido.rodada : 0;
  const tentativa = mesmaPergunta ? pedido.tentativa : 0;

  const sementes = useMemo(() => sementesParaVoce(obras, rodada), [obras, rodada]);
  const chaveDasSementes = sementes.map((s) => s.obra.id).join(",");

  // A pergunta inteira numa string. Trocar qualquer parte dela faz a
  // consulta de novo; nada mais faz.
  const pergunta = `${chaveDaPergunta}|${chaveDasSementes}|${rodada}|${tentativa}`;
  // ---------- estante a caminho NÃO é estante vazia ----------
  // Enquanto a estante não chega, `obras` é `[]` — e uma lista vazia
  // aqui quer dizer "conta nova". Com gêneros escolhidos à mão, isso
  // virava pergunta no tipo padrão (mangá), sem tirar o que a pessoa já
  // tem. Em 24/09 a estante do dono levou 68 s para chegar a um celular
  // de sinal fraco, e a seção mostrou só mangá, com JoJo recomendado a
  // quem já tinha JoJo. Esperando, nenhuma pergunta sai antes da hora.
  const podeRecomendar = !esperandoEstante && generos.length > 0 && tipos.length > 0;

  useEffect(() => {
    if (!podeRecomendar) return undefined;
    let vivo = true;

    // ---------- uma fonte que cai não apaga as outras ----------
    // As duas famílias vão em paralelo (são independentes, e em série a
    // espera seria a soma), e cada uma volta com o que conseguiu MAIS a
    // notícia de ter caído. Um `Promise.all` cru transformava a queda de
    // qualquer uma na queda da seção inteira — era isso que apagava a
    // lista quando um id de semente estava velho.
    //
    // O erro na tela fica reservado para quando não sobrou NADA para
    // mostrar: com uma fonte de pé, a pessoa vê a lista dela, e dizer
    // "não foi possível" ao lado de seis cards seria mentira.
    Promise.all([
      // A mesma página para as duas famílias: "trocar" troca tudo, e
      // não só metade da lista.
      candidatosDeSemente(sementes, POR_VEZ, rodada + 1),
      candidatosDeGenero(combinacoes, POR_VEZ, rodada + 1),
    ]).then((familias) => {
      if (!vivo) return;
      // Semente primeiro: `diversificar` intercala pela ordem das listas,
      // e o card mais forte deve abrir a seção.
      const consultas = familias.flat();
      const listas = consultas.map((c) => c.itens);
      const temCandidato = listas.some((l) => l.length > 0);
      setResposta({
        pergunta,
        listas,
        // Falhou só quando não sobrou NADA para mostrar: com uma fonte de
        // pé, a pessoa vê a lista dela, e dizer "não foi possível" ao
        // lado de seis cards seria mentira.
        erro: consultas.some((c) => c.caiu) && !temCandidato,
        espera: esperaDoAniList(),
      });
    });

    return () => {
      vivo = false;
    };
  }, [pergunta, podeRecomendar, combinacoes, sementes, rodada]);

  const atual = resposta && resposta.pergunta === pergunta ? resposta : null;

  // ---------- o que sai da lista, e por quê ----------
  // O que já está na sua estante (a mesma conferência das outras listas,
  // por vínculo ou por nome e tipo — e o tipo aqui é o do PRÓPRIO item),
  // o que você dispensou, e — se a pessoa filtrou por tipo NA TELA — o
  // que não é esse tipo. Os três saem ANTES de diversificar: cortar
  // franquia ou filtrar por tipo depois poderia gastar a vaga de um item
  // que ia ser removido logo em seguida, e um tipo minoritário sobraria
  // com menos cards do que tinha direito.
  const itens = useMemo(() => {
    if (!atual || atual.erro) return [];
    const indice = indiceDaEstante(obras);
    const fora = new Set(dispensadas || []);
    const limpas = atual.listas
      .filter((lista) => !filtroValido || lista.every((it) => it.tipo === filtroValido))
      .map((lista) =>
        lista.filter(
          ({ sug, tipo }) =>
            !fora.has(String(sug.id)) && !indice.obraDe({ titulo: sug.titulo, tipo })
        )
      );
    // O título mora dentro do embrulho (`{ sug, motivo, tipo }`), e sem
    // dizer isso o corte de franquia não corta nada — ver `diversificar`.
    return diversificar(limpas, undefined, (item) => item.sug.titulo);
  }, [atual, obras, dispensadas, filtroValido]);

  // ---------- "não perguntei nada" NÃO é "não sobrou nada" ----------
  // Um tipo sem gênero que a fonte dele entenda, e sem semente daquele
  // tipo, não gerou consulta nenhuma. A lista dele vem vazia pelo mesmo
  // caminho de quem já viu tudo — e a tela dizia a frase de quem já viu
  // tudo, que fala da estante da pessoa. São coisas diferentes e a tela
  // precisa poder dizer coisas diferentes.
  const tiposSemPergunta = useMemo(() => {
    // A semente só vira consulta onde o AniList responde — é a mesma
    // regra do `candidatosDeSemente`, e ela precisa ser a mesma nos dois
    // lugares. Uma série bem avaliada e vinculada ENTRA em `sementes` e
    // mesmo assim não gera pergunta nenhuma; contá-la aqui devolvia a
    // frase errada ("você já tem ou já dispensou") justamente para quem
    // tem série boa na estante — o caso que este arquivo existe para
    // acertar.
    const comSemente = new Set(
      sementes
        .map((s) => (s.obra && s.obra.tipo) || "manga")
        .filter((tipo) => FONTE_DO_TIPO[tipo] === "anilist")
    );
    return tipos.filter((t) => !comSemente.has(t) && !combinacoes.some((c) => c.tipo === t));
  }, [tipos, combinacoes, sementes]);

  return {
    itens,
    tipos,
    generos,
    sementes,
    // Os tipos que apareceram nas fichinhas e não tinham o que perguntar.
    tiposSemPergunta,
    podeRecomendar,
    carregando: podeRecomendar && !atual,
    erro: Boolean(atual && atual.erro),
    // Sem candidato depois de tirar o que você tem, o que dispensou e o
    // filtro de tipo: é diferente de falhar, e a tela diz outra coisa.
    vazio: Boolean(atual && !atual.erro && itens.length === 0),
    // O 429 chega aqui como lista vazia (ver `porGeneroNaRede`), e a tela
    // precisa saber diferenciar "acabaram os candidatos" de "o catálogo
    // pediu uma pausa" — a mesma distinção que a busca já faz.
    espera: (atual && atual.espera) || 0,
    // ---------- trocar é uma PERGUNTA nova, não a mesma de novo ----------
    // Gira as sementes e avança a página. `tentativa` soma junto porque
    // quem aperta depois de uma falha de rede precisa que a consulta
    // aconteça mesmo quando a pergunta em si não mudou.
    trocar: () =>
      setPedido((p) => {
        const base = p.chave === chaveDaPergunta ? p : { rodada: 0, tentativa: 0 };
        return { chave: chaveDaPergunta, rodada: base.rodada + 1, tentativa: base.tentativa + 1 };
      }),
  };
}
