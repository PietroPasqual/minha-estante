import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import {
  estantesDe,
  outroLado,
  resumoDosAmigos,
  rankingMangasDosAmigos,
  COLUNAS_RANKING_MANGAS,
} from "../../services/socialService";
import {
  montarRanking,
  montarRankingDeResumos,
  montarRankingDeMangas,
  montarRankingDaSemana,
  montarRankingPorMidia,
  porTipoDe,
  RECORTES_POR_MIDIA,
  resumosDeMangas,
  resumoDeMangas,
  entraNoRecorte,
  RECORTE_MANGAS,
} from "../../lib/ranking";
import { fmtChap, TIPOS } from "../../lib/helpers";
import { rankingSemanalDosAmigos } from "../../services/rankingSemanalService";
import Segmentado from "../../components/Segmentado";
import { IconMedalha } from "../../components/Icons";
import NomeComSelo from "../../components/NomeComSelo";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";
import { insigniasGuardadas } from "../../lib/insignias";

const POSICOES_COM_MEDALHA = 3;

// ---------- os dois recortes ----------
// "Geral" é o ranking de sempre, e continua sendo o que abre: quem não
// tocar no controle vê exatamente a tela de antes. "Mangás/Manhwas" é a
// comparação numa unidade só — ver o cabeçalho de `pontosDeManga` em
// lib/ranking.js para o que conta e por quê.
const RECORTES = [
  { id: "geral", rotulo: "Geral" },
  { id: "semana", rotulo: "Esta semana" },
  { id: "mangas", rotulo: "Mangás/Manhwas" },
  { id: "video", rotulo: "Animes/Séries" },
  { id: "livros", rotulo: "Livros" },
];

// ---------- os números de uma linha, um por pílula ----------
// O primeiro é o que ordena a lista e sai em destaque (`forte`). No Geral
// a frase de unidades (`lido`) já vem com " · " entre as partes — é ali
// que ela é separada. No recorte de mangás, pontos e finalizadas lado a
// lado, e nunca somados: ver `finalizadaNoRecorte` em lib/ranking.js.
function pilulasDa(l, querMangas, querSemana, porMidia) {
  if (porMidia) {
    return [
      { texto: `${fmtChap(l.pontos)} ${RECORTES_POR_MIDIA[porMidia].unidade}`, classe: "forte" },
    ];
  }
  if (querSemana) {
    return [
      { texto: `${l.xp} XP`, classe: "forte" },
      ...(l.lido ? l.lido.split(" · ").map((texto) => ({ texto })) : [{ texto: "nada ainda" }]),
    ];
  }
  if (querMangas) {
    return [
      { texto: `${fmtChap(l.pontos)} ${TIPOS.manga.unidade}`, classe: "forte" },
      {
        texto: `${l.finalizadas} ${l.finalizadas === 1 ? "finalizado" : "finalizados"}`,
        classe: "rank-fim",
      },
    ];
  }
  const lido = (l.lido || fmtChap(l.caps)).split(" · ");
  return [
    ...lido.map((texto, i) => ({ texto, classe: i === 0 ? "forte" : "" })),
    { texto: `${l.obras} ${l.obras === 1 ? "obra" : "obras"}` },
    ...(l.ativas > 0
      ? [{ texto: `${l.ativas} ${l.ativas === 1 ? "ativa" : "ativas"}`, classe: "rank-ativo" }]
      : []),
  ];
}

// ---------- Ranking entre amigos ----------
// Montado com as estantes (legíveis entre amigos). A tabela de leituras
// é privada de cada um, então a comparação usa o total acumulado.
//
// ---------- era um modal, virou aba ----------
// Pedido do dono (30/09): o ranking morava num modal aberto por um botão
// "Ver ranking" em cima da Trilha, e passou a ser a terceira aba do
// Social, ao lado dela. É uma tela que se visita e se compara — do mesmo
// tipo que a Trilha —, e como modal ela não tinha endereço próprio de
// aba nem aparecia na fileira que mostra o que o Social tem.
//
// Por isso não há título nem "Fechar": quem diz o que é esta tela é a
// aba ativa, e sair é trocar de aba ou de seção, como na Trilha.
export default function Ranking() {
  const user = useStore((s) => s.user);
  const amizades = useStore((s) => s.amizades);
  const nomes = useStore((s) => s.nomes);
  const perfil = useStore((s) => s.perfil);
  const obras = useStore((s) => s.obras);
  const abrirMiniPerfil = useStore((s) => s.abrirMiniPerfil);

  // `resumos` é o caminho novo (o banco soma); `estantes` é o antigo (o
  // navegador soma, baixando a estante inteira de cada amigo). Só um dos
  // dois fica preenchido.
  const [resumos, setResumos] = useState(null);
  const [estantes, setEstantes] = useState(null);
  const [recorte, setRecorte] = useState("geral");
  // O recorte de mangás só vai à rede quando é escolhido: quem abre o
  // ranking e fica no Geral não paga uma segunda consulta que não vai
  // ver. Uma vez carregado, alternar não busca de novo.
  //
  // ---------- o resultado vale para UMA lista de amigos ----------
  // Guardado junto da `chave` (os ids) que o produziu. Guardado sozinho,
  // o primeiro resultado ficava para sempre: abrir o ranking antes de as
  // amizades carregarem congelava uma lista vazia, e aceitar ou desfazer
  // uma amizade com a tela aberta não mudava nada até sair e voltar. Com a
  // chave junto, lista de amigos nova é resultado velho — e busca de novo.
  const [mangasGuardados, setMangasGuardados] = useState(null);
  const querMangas = recorte === "mangas";
  const querSemana = recorte === "semana";
  const porMidia = RECORTES_POR_MIDIA[recorte] ? recorte : null;
  // `undefined` = ainda não perguntou; `null` = o banco não tem a função.
  const [semana, setSemana] = useState(undefined);

  const ids = useMemo(
    () => amizades.filter((a) => a.status === "aceita").map((a) => outroLado(a, user.id)),
    [amizades, user.id]
  );
  // a chave é o texto dos ids: `obras` e `nomes` ganham identidade nova a
  // cada atualização da estante ou do social, e como dependências do
  // efeito faziam o ranking rebuscar as estantes dos amigos à toa
  const chave = ids.join(",");

  useEffect(() => {
    let vivo = true;
    const ids = chave ? chave.split(",") : [];
    // ---------- os números vêm somados, quando o banco souber ----------
    // `estantesDe` baixa TODA obra de TODO amigo para o navegador somar:
    // 30 amigos de 200 obras são 6.000 linhas para produzir 30 números.
    // Ver supabase/resumo-dos-amigos.sql.
    resumoDosAmigos(ids)
      .then((porPessoa) => {
        if (!vivo) return;
        // `null` é "este banco ainda não tem a função" — aí vale o
        // caminho de sempre.
        if (porPessoa) return setResumos(porPessoa);
        return estantesDe(ids)
          .then((estantesPorPessoa) => vivo && setEstantes(estantesPorPessoa))
          .catch(() => vivo && setEstantes({}));
      })
      .catch(() => vivo && setEstantes({}));
    return () => {
      vivo = false;
    };
  }, [chave]);

  // ---------- o recorte de mangás, no mesmo molde ----------
  // O banco soma (`ranking_mangas_dos_amigos`); sem a função, `null`, e
  // a conta vem para o navegador pela MESMA regra (`resumosDeMangas`).
  // Um erro qualquer vira ranking vazio, como no Geral — a tela diz que
  // ninguém entra em vez de ficar carregando para sempre.
  const mangas =
    mangasGuardados && mangasGuardados.chave === chave ? mangasGuardados.porPessoa : null;

  useEffect(() => {
    if (!querMangas || mangas) return;
    const setMangas = (porPessoa) => setMangasGuardados({ chave, porPessoa });
    let vivo = true;
    const ids = chave ? chave.split(",") : [];
    rankingMangasDosAmigos(ids)
      .then((porPessoa) => {
        if (!vivo) return;
        if (porPessoa) return setMangas(porPessoa);
        return estantesDe(ids, { colunas: COLUNAS_RANKING_MANGAS, tipo: RECORTE_MANGAS.tipo })
          .then((estantesPorPessoa) => vivo && setMangas(resumosDeMangas(estantesPorPessoa)))
          .catch(() => vivo && setMangas({}));
      })
      .catch(() => vivo && setMangas({}));
    return () => {
      vivo = false;
    };
  }, [chave, querMangas, mangas]);

  // o seu total sai da estante que já está na memória: muda na hora, sem
  // ir à rede de novo
  // Pergunta de novo a cada vez que o recorte é aberto: o placar da
  // semana muda enquanto a pessoa lê, e um número de dez minutos atrás
  // num placar que se diz "desta semana" é o que não pode aparecer.
  useEffect(() => {
    if (!querSemana) return;
    let vivo = true;
    rankingSemanalDosAmigos()
      .then((porPessoa) => vivo && setSemana(porPessoa))
      .catch(() => vivo && setSemana({}));
    return () => {
      vivo = false;
    };
  }, [querSemana, chave]);

  const linhas = useMemo(() => {
    if (porMidia) {
      // O resumo do banco quando há; senão as estantes, pela mesma régua.
      const fonte = resumos
        ? Object.fromEntries(Object.entries(resumos).map(([uid, r]) => [uid, r.porTipo]))
        : estantes
          ? Object.fromEntries(Object.entries(estantes).map(([uid, o]) => [uid, porTipoDe(o)]))
          : null;
      return fonte ? montarRankingPorMidia(fonte, obras, nomes, user.id, porMidia) : null;
    }
    if (querSemana) return semana ? montarRankingDaSemana(semana, ids, nomes, user.id) : null;
    if (querMangas) return mangas ? montarRankingDeMangas(mangas, obras, nomes, user.id) : null;
    if (resumos) return montarRankingDeResumos(resumos, obras, nomes, user.id);
    if (estantes) return montarRanking({ ...estantes, [user.id]: obras }, nomes, user.id);
    return null;
  }, [
    porMidia,
    querSemana,
    semana,
    ids,
    querMangas,
    mangas,
    resumos,
    estantes,
    obras,
    nomes,
    user.id,
  ]);

  // Você também só entra com o mínimo de mangás. Sumir da própria lista
  // sem explicação pareceria defeito, então a tela diz quanto falta.
  const faltamMeus = useMemo(() => {
    if (!querMangas) return 0;
    const meu = resumoDeMangas(obras);
    return entraNoRecorte(meu) ? 0 : RECORTE_MANGAS.minimo - meu.mangas;
  }, [querMangas, obras]);

  const nomeDa = (l) => (
    <NomeComSelo
      classeNome="rank-nome"
      nome={l.nome}
      titulo={(l.eu ? perfil && perfil.titulo : nomes[l.uid] && nomes[l.uid].titulo) || null}
      cor={(l.eu ? perfil && perfil.cor_destaque : nomes[l.uid] && nomes[l.uid].cor) || null}
      insignias={insigniasGuardadas(
        l.eu ? perfil && perfil.insignias : nomes[l.uid] && nomes[l.uid].insignias
      )}
    />
  );

  return (
    <section className="rank-pagina" aria-label="Ranking entre amigos">
      <Segmentado
        opcoes={RECORTES}
        valor={recorte}
        onChange={setRecorte}
        rotulo="Recorte do ranking"
        className="rank-recorte"
      />
      <p className="sub">
        {porMidia === "video"
          ? "Episódios de anime, série e dorama somados nas estantes. Entra quem tem pelo menos um."
          : porMidia === "livros"
            ? "Páginas de livro somadas nas estantes. Entra quem tem pelo menos um livro."
            : querSemana
              ? "Quanto cada um leu desde segunda, em XP — a régua do nível, que não deixa um filme de duas horas valer mais que uma semana de mangá. Zera toda segunda."
              : querMangas
                ? `Capítulos de mangá/manhwa lidos — Lendo, Em pausa e Finalizado. Fila e Dropado não contam. Entra quem tem pelo menos ${RECORTE_MANGAS.minimo} mangás na estante.`
                : "Comparação por capítulos acumulados nas estantes."}
      </p>
      {faltamMeus > 0 && (
        <p className="label-hint rank-falta">
          Você ainda não entra neste recorte: falta{faltamMeus === 1 ? "" : "m"} {faltamMeus}{" "}
          {faltamMeus === 1 ? "mangá" : "mangás"} na sua estante.
        </p>
      )}

      {querSemana && semana === null ? (
        // Quem vê isto é quem usa o app, não quem roda o banco: a frase não
        // fala de SQL. O que falta rodar está no PENDENTE.md.
        <p className="con-vazio">O placar da semana ainda não está disponível. Volte mais tarde.</p>
      ) : !linhas ? (
        <div className="loading mono">carregando…</div>
      ) : !linhas.some((l) => !l.eu) ? (
        // ---------- vazio é "nenhum amigo na lista", e não "uma linha só" ----------
        // Era `linhas.length <= 1`, que valia enquanto a sua linha estava
        // sempre lá. No recorte de mangás ela é opcional (o mínimo de 2), e
        // "uma linha só" pode ser justamente o único amigo que entrou — a
        // tela o escondia atrás de um "Adicione amigos".
        <p className="con-vazio">
          {querMangas && ids.length
            ? `Nenhum amigo entra neste recorte ainda: é preciso ter pelo menos ${RECORTE_MANGAS.minimo} mangás na estante.`
            : "Adicione amigos para comparar as estantes."}
        </p>
      ) : (
        <div className="rank-lista">
          {linhas.map((l) => (
            <div
              className={`rank-linha ${l.eu ? "eu" : ""}`}
              key={l.uid}
              // o pódio pinta a faixa e o selo da posição com a cor da
              // medalha (ver social.css); do 4º em diante não há atributo
              data-pos={l.pos <= POSICOES_COM_MEDALHA ? l.pos : undefined}
            >
              {/* Medalha até o 3º, número do 4º em diante. A posição vem
                  do total, não da ordem na lista: empatados dividem o
                  lugar. */}
              <span className="rank-pos display">
                {l.pos <= POSICOES_COM_MEDALHA ? (
                  <IconMedalha
                    className={`rank-medalha pos-${l.pos}`}
                    role="img"
                    aria-label={`${l.pos}º lugar`}
                  />
                ) : (
                  `${l.pos}º`
                )}
              </span>
              {/* Nome em cima, números embaixo. Lado a lado, a linha de
                  números (que pode ter três unidades e dois contadores)
                  espremia o nome até ele quebrar no meio da palavra —
                  "Você" saía como "Vo / cê". */}
              <div className="rank-corpo">
                {/* O selo é do dono DAQUELA linha, e a cor idem: um
                    ranking é dez pessoas empilhadas, e a assinatura de
                    cada uma não pode escorrer para a linha de baixo. A
                    sua própria linha usa o seu perfil, que está na
                    memória — ver o mesmo par no FeedCard. */}
                {/* ---------- quem está na frente, a um toque ----------
                    A linha era só leitura: ver o líder exigia sair do
                    ranking e procurá-lo nos amigos. O nome abre o
                    mini-perfil, como numa sugestão ou num comentário.
                    A sua própria linha fica como estava — abrir você
                    mesmo não responde nada. */}
                {l.eu ? (
                  nomeDa(l)
                ) : (
                  <button
                    type="button"
                    className="rank-quem"
                    onClick={(e) => abrirMiniPerfil(l.uid, l.nome, e.currentTarget)}
                  >
                    {nomeDa(l)}
                  </button>
                )}
                {/* Cada número numa pílula. Numa frase mono só, a linha
                    "200987 cap. · 49 ep. · 1 min · 15 obras · 2 ativas"
                    quebrava no meio de um par número/unidade. O " · "
                    continua no texto (a leitura em voz alta e o copiar
                    colar dizem a mesma frase de antes); só não aparece,
                    porque a pílula já separa. */}
                <span className="rank-dados">
                  {pilulasDa(l, querMangas, querSemana, porMidia).map((p, i) => (
                    <span key={i} className="rank-dado-par">
                      {i > 0 && <span className="rank-sep"> · </span>}
                      <span className={`rank-pilula ${p.classe || ""}`}>{p.texto}</span>
                    </span>
                  ))}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
