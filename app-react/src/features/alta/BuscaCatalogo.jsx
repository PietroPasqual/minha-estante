import { useMemo } from "react";
import { useStore } from "../../store/useStore";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import Capa from "../../components/Capa";
import Vazio from "../../components/Vazio";
import { IconBusca } from "../../components/Icons";
import BotaoQueroComecar from "./BotaoQueroComecar";
import EstadoDaSecao from "./EstadoDaSecao";
import { useBuscaCatalogo } from "../../hooks/useBuscaCatalogo";
import { indiceDaEstante } from "../../lib/vinculoCatalogo";
import { midiaDaSugestao } from "../../lib/catalogo";
import { resumo } from "../../lib/sinopse";
import { emPortugues } from "../../lib/generos";
import { TIPOS, tipoDe } from "../../lib/helpers";
import { IconeTipo } from "../../components/Icons";

// ---------- Encontrar novas obras ----------
// A descoberta tinha duas listas prontas e nenhuma pergunta. Quem chegava
// atrás de uma obra específica — a que um amigo citou, a que apareceu no
// vídeo — não tinha o que fazer aqui: a lupa do topo procura na SUA
// estante, e a única porta para o catálogo era começar um cadastro.
//
// Esta é a pergunta que faltava. Ela consulta as MESMAS fontes que as
// sugestões do formulário (ver `useBuscaCatalogo`), e cada resultado
// oferece as duas ações que a descoberta já tem: abrir a ficha e
// adicionar em "Começar".
//
// ---------- e ela não cadastra nada ao listar ----------
// Um resultado é uma resposta do AniList, do MangaDex, do TMDB ou da Open
// Library — não uma linha do catálogo compartilhado. A linha em `midias`
// nasce quando alguém ESCOLHE a obra (ver `adicionarDoCatalogo`), e não
// quando ela passa numa lista.

// Os seis tipos, na ordem de `TIPOS`. O tipo não é enfeite: ele decide a
// FONTE consultada — mangá vai ao MangaDex e ao AniList, série e filme ao
// TMDB, livro à Open Library. Procurar "Vinland Saga" como anime e como
// mangá são duas perguntas com duas respostas certas.
// ---------- o desenho do chip é o ÍCONE do app, e não o emoji ----------
// "Pode mudar os ícones também", o dono, com foto dos chips. Eram os
// emoji do `TIPOS` (📚 📺 🎭 🌸 🎬 📖) — coloridos, de outra família, e
// do tamanho que o sistema quisesse: os mesmos três problemas que
// tiraram o `★` de favorito e o cadeado do seletor de status.
//
// O `IconeTipo` já desenha os seis, traçado como o resto do app, e é o
// mesmo que o card, o tile e a ficha usam para dizer o tipo de uma obra.
// O emoji continua existindo no `TIPOS` porque ele serve em texto puro
// (avisos, feed), onde não há onde pendurar um SVG.
const CHIPS = Object.entries(TIPOS).map(([id, t]) => ({ id, label: t.label }));

function Resultado({ sug, tipo, obra, aoAdicionar, aoAbrir, aoAbrirFicha }) {
  const t = tipoDe({ tipo });
  // O que distingue duas obras parecidas: o ano separa a adaptação do
  // original, o total separa a série da temporada única, e a nota separa
  // a obra do derivado que o catálogo empurra junto.
  const meta = [
    sug.total ? `${sug.total} ${t.unidade}` : null,
    sug.ano ? String(sug.ano) : null,
    sug.nota ? `★ ${sug.nota.toFixed(1)}` : null,
    sug.pub === "finalizada" ? "finalizada" : null,
  ].filter(Boolean);

  return (
    <li className="bcat-item">
      {/* Os mesmos dois controles das listas de baixo, e pela mesma razão:
          o corpo abre a ficha, o botão adiciona, e um nunca é filho do
          outro. */}
      <button
        type="button"
        className="bcat-abrir"
        onClick={() => aoAbrirFicha(sug)}
        aria-label={`Ver a ficha de ${sug.titulo}`}
      >
        <Capa url={sug.capa} nome={sug.titulo} className="bcat-capa" />
        <span className="bcat-texto">
          <strong className="bcat-nome">{sug.titulo}</strong>
          {meta.length > 0 && <span className="bcat-meta mono">{meta.join(" · ")}</span>}
          {sug.sinopse && <span className="bcat-sinopse">{resumo(sug.sinopse, 120)}</span>}
          {sug.generos && sug.generos.length > 0 && (
            <span className="bcat-generos">
              {sug.generos.slice(0, 3).map((g) => (
                <span className="bcat-genero" key={g}>
                  {emPortugues(g)}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
      <BotaoQueroComecar
        midia={midiaDaSugestao(sug, tipo)}
        obra={obra}
        aoAdicionar={aoAdicionar}
        aoAbrir={aoAbrir}
        className="bcat-add"
      />
    </li>
  );
}

export default function BuscaCatalogo() {
  const termo = useStore((s) => s.buscaCatalogo);
  const tipo = useStore((s) => s.tipoCatalogo);
  const setBuscaCatalogo = useStore((s) => s.setBuscaCatalogo);
  const setTipoCatalogo = useStore((s) => s.setTipoCatalogo);
  const obras = useStore((s) => s.obras);
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const irParaObra = useStore((s) => s.irParaObra);
  const abrirFicha = useStore((s) => s.abrirFicha);
  const abrirForm = useStore((s) => s.abrirForm);

  const {
    resultados,
    carregados,
    generos,
    genero,
    escolherGenero,
    limparFiltros,
    filtrando,
    buscando,
    vazio,
    erro,
    espera,
    curto,
    temMais,
    verMais,
    quantos,
    tentarDeNovo,
  } = useBuscaCatalogo(termo, tipo);

  // A mesma conferência das listas de baixo: quem já está na estante
  // aparece com "Abrir na minha estante" em vez do botão de adicionar.
  // Aqui ela vale por NOME e tipo, porque o resultado ainda não tem
  // vínculo — é exatamente o caso que o `vinculoCatalogo` cobre.
  const indice = useMemo(() => indiceDaEstante(obras), [obras]);

  return (
    <section className="bcat">
      {/* ---------- o cabeçalho é o do app, e não um h3 solto ----------
          Os três blocos desta seção nasceram com um título de 15px em
          negrito — inventado aqui, e diferente do resto do app. O
          `CabecalhoSecao` é a peça que o Perfil e a estante já usam:
          título em versal com a sombra vermelha, subtítulo de contexto e
          a régua embaixo. Trocar por ela é o que faz esta tela parecer
          parte do mesmo produto, que era o pedido. */}
      <CabecalhoSecao
        titulo="Encontrar novas obras"
        nivel={3}
        subtitulo="Procura nos catálogos — mangá, anime, série, filme e livro —, e não na sua estante."
      />

      <div className="bcat-campo">
        <IconBusca aria-hidden="true" />
        <input
          type="search"
          className="bcat-input"
          placeholder="Nome da obra…"
          aria-label="Procurar uma obra no catálogo"
          autoComplete="off"
          value={termo}
          onChange={(e) => setBuscaCatalogo(e.target.value)}
        />
        {termo && (
          <button type="button" className="bcat-limpar" onClick={() => setBuscaCatalogo("")}>
            Limpar
          </button>
        )}
      </div>

      {/* ---------- o tipo é pergunta, não filtro ----------
          Ele não peneira o que já veio: ele decide a FONTE consultada.
          Por isso vive ao lado do campo, e não escondido atrás de um
          "filtros" — trocar de tipo é refazer a pergunta. */}
      <div className="bcat-tipos" role="group" aria-label="Tipo de obra a procurar">
        {CHIPS.map((c) => (
          <button
            type="button"
            key={c.id}
            className={`bcat-tipo${c.id === tipo ? " on" : ""}`}
            aria-pressed={c.id === tipo}
            onClick={() => setTipoCatalogo(c.id)}
          >
            <IconeTipo tipo={c.id} aria-hidden="true" />
            {c.label}
          </button>
        ))}
      </div>

      {/* Cada estado com a sua resposta, e nunca um no lugar do outro:
          "digite mais", "procurando", "o catálogo pediu pausa", "não deu
          para perguntar" e "não existe" levam a cinco lugares diferentes. */}
      {curto ? (
        <p className="bcat-estado label-hint">Digite ao menos três letras.</p>
      ) : buscando || erro ? (
        // A mesma peça das duas listas de baixo: um "Tentar novamente" só,
        // e um texto próprio para quem está sem conexão — ver
        // `EstadoDaSecao`.
        <EstadoDaSecao
          carregando={buscando}
          erro={erro}
          aoTentar={tentarDeNovo}
          oQue="os resultados"
        />
      ) : vazio && espera > 0 ? (
        // ---------- pausa do catálogo NÃO é "não existe" ----------
        // O 429 chegava na tela igualzinho a "não achei nada", e a
        // reação natural a isso — procurar de novo — é o pior momento
        // possível. Só entra quando a lista veio vazia: uma das fontes
        // pode ter batido no limite enquanto a outra respondeu, e
        // esconder resultados bons atrás de um aviso seria pior.
        <p className="bcat-estado label-hint">
          O catálogo pediu uma pausa de {espera}s. Tente de novo daqui a pouco.
        </p>
      ) : vazio ? (
        <Vazio
          titulo={`Nada como "${termo.trim()}" no catálogo`}
          linha="Pode ser outro tipo de obra — ou um nome que só existe por aqui."
          enfeite="(・_・)"
          // Não achar não pode ser um beco: o cadastro manual continua
          // sendo o caminho, e o termo vai junto para não ser redigitado.
          acao={{
            rotulo: "Cadastrar à mão",
            onClick: () => abrirForm({ name: termo.trim(), tipo, status: "comecar" }),
          }}
        />
      ) : (
        <>
          {/* ---------- os gêneros, quando a fonte os manda ----------
              Saem dos próprios resultados, então a lista muda junto com a
              resposta e nunca oferece uma combinação vazia. Série, dorama
              e filme não têm nenhum: a busca do TMDB devolve gênero como
              número, e chip que não filtra nada é pior que chip nenhum. */}
          {generos.length > 0 && (
            <div className="bcat-filtros" role="group" aria-label="Filtrar por gênero">
              {generos.map((g) => (
                <button
                  type="button"
                  key={g.chave}
                  className={`bcat-genero-filtro${g.chave === genero ? " on" : ""}`}
                  aria-pressed={g.chave === genero}
                  // Tocar no que já está escolhido desliga: é o mesmo
                  // gesto para ligar e desligar, sem um segundo controle.
                  onClick={() => escolherGenero(g.chave === genero ? null : g.chave)}
                >
                  {g.nome} <span className="mono">{g.n}</span>
                </button>
              ))}
            </div>
          )}

          {/* O filtro ativo fica escrito, e não só aceso: o chip some da
              vista quando a lista rola, e a linha do alcance é onde a
              pessoa lê por que a lista encolheu. */}
          {filtrando && (
            <p className="bcat-alcance label-hint">
              Filtrando <strong>{resultados.length}</strong> de {carregados} resultados carregados —
              o filtro vale para o que já veio, e não para o catálogo inteiro.{" "}
              <button type="button" className="bcat-mais" onClick={limparFiltros}>
                Limpar filtros
              </button>
            </p>
          )}

          {filtrando && resultados.length === 0 ? (
            // Filtrar até não sobrar nada NÃO é "o catálogo não tem":
            // é este recorte, nestes N carregados. A saída é desfazer o
            // recorte — ou carregar mais e filtrar de novo.
            <Vazio
              titulo="Nenhum dos resultados carregados é desse gênero"
              linha={`Os outros ${carregados - resultados.length} não têm o gênero escolhido.`}
              acao={{ rotulo: "Limpar filtros", onClick: limparFiltros }}
            />
          ) : (
            <ul className="bcat-lista">
              {resultados.map((sug) => (
                <Resultado
                  key={`${tipo}:${sug.id}`}
                  sug={sug}
                  tipo={tipo}
                  obra={indice.obraDe({ titulo: sug.titulo, tipo })}
                  aoAdicionar={adicionarDoCatalogo}
                  aoAbrir={irParaObra}
                  aoAbrirFicha={(s) => abrirFicha(midiaDaSugestao(s, tipo))}
                />
              ))}
            </ul>
          )}

          {/* ---------- o alcance do que está na tela ----------
              A lista é dos primeiros N resultados, e não do catálogo
              inteiro. Dizer o número evita a leitura de que "só existem
              estes" — que é o que faria alguém desistir cedo demais.

              Só quando a resposta veio CHEIA: com menos itens que o
              pedido, a lista É tudo o que o catálogo tem para o termo, e
              chamá-la de "os primeiros" inventaria uma continuação. E não
              quando há filtro: ali quem fala do alcance é a linha do
              filtro, logo acima. */}
          {!filtrando && carregados >= quantos && (
            <p className="bcat-alcance label-hint">
              Mostrando os {carregados} primeiros resultados.
              {temMais && " Há mais."}
            </p>
          )}
          {temMais && (
            <button type="button" className="con-btn bcat-vermais" onClick={verMais}>
              Ver mais resultados
            </button>
          )}
        </>
      )}
    </section>
  );
}
