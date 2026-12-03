import { useState } from "react";
import { useStore } from "../../store/useStore";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import Capa from "../../components/Capa";
import { IconeTipo } from "../../components/Icons";
import BotaoQueroComecar from "./BotaoQueroComecar";
import EstadoDaSecao from "./EstadoDaSecao";
import { useParaVoce } from "../../hooks/useParaVoce";
import { midiaDaSugestao } from "../../lib/catalogo";
import { gravarPreferencias, lerPreferencias, QUANTOS_GENEROS } from "../../lib/gostos";
import { tipoDe } from "../../lib/helpers";

// ---------- Para você ----------
// A terceira lista da descoberta, e a única que fala de VOCÊ. As outras
// duas são sobre a comunidade ("quem mexeu esta semana", "quem tem o
// quê"); esta lê a sua estante e diz, em cada card, qual regra a trouxe.
//
// ---------- a frase é a regra, não um enfeite ----------
// "Porque você avaliou bem obras de Fantasia" só aparece se foi ISSO que
// ordenou a lista. O motivo viaja colado no item desde o `useParaVoce`,
// e não é escolhido na hora de desenhar — é o que impede a tela de
// descrever uma regra enquanto a lista obedece a outra.
//
// ---------- e quando não há base, ela DIZ que não há ----------
// Estante nova, ou só com série e filme (o catálogo de candidatos é o
// AniList, que não cobre série ocidental), não recebe uma lista com cara
// de recomendação individual: recebe um convite para escolher gêneros, e
// as populares logo abaixo continuam onde estavam.

// Os gêneros oferecidos a quem ainda não tem estante. Poucos e
// conhecidos, e todos existem na fonte de candidatos (ver
// `generoDoAniList`): uma escolha que não devolve nada seria pior que
// nenhuma escolha.
const PARA_COMECAR = ["Ação", "Aventura", "Comédia", "Drama", "Fantasia", "Romance", "Terror"];

function Sugestao({ item, motivo, obra, aoAdicionar, aoAbrir, aoAbrirFicha, aoDispensar }) {
  const { sug, tipo } = item;
  const t = tipoDe({ tipo });
  const meta = [
    sug.total ? `${sug.total} ${t.unidade}` : null,
    sug.ano ? String(sug.ano) : null,
    sug.nota ? `★ ${sug.nota.toFixed(1)}` : null,
  ].filter(Boolean);

  return (
    <li className="pv-item">
      <button
        type="button"
        className="pv-abrir"
        onClick={() => aoAbrirFicha(sug)}
        aria-label={`Ver a ficha de ${sug.titulo}`}
      >
        <Capa url={sug.capa} nome={sug.titulo} className="pv-capa" />
        <span className="pv-texto">
          <strong className="pv-nome">{sug.titulo}</strong>
          {meta.length > 0 && <span className="pv-meta mono">{meta.join(" · ")}</span>}
          {/* A justificativa fica no CARD quando os itens vêm de
              gêneros diferentes: com dois intercalados, uma frase só no
              cabeçalho seria verdadeira para metade da lista. Quando ela
              vale para a lista toda, quem desenha manda `null` e a frase
              é dita uma vez lá em cima. */}
          {motivo && <span className="pv-motivo">{motivo}</span>}
        </span>
      </button>
      <span className="pv-acoes">
        <BotaoQueroComecar
          midia={midiaDaSugestao(sug, tipo)}
          obra={obra}
          aoAdicionar={aoAdicionar}
          aoAbrir={aoAbrir}
          className="pv-add"
        />
        {/* Dispensar é o contrapeso da recomendação: sem ele, a lista
            insiste na mesma obra toda vez que a aba abre.

            Ele era a frase "Não tenho interesse", sublinhada, embaixo do
            botão — três links iguais empilhados numa tela de seis
            cartões, e o elemento mais chamativo de uma lista onde nada
            deveria gritar. O ✕ é o mesmo gesto com o peso certo, e é o
            mesmo desenho que a barra de dicas já usa para dispensar.
            A frase inteira continua existindo, no rótulo acessível e no
            balão — que é onde ela faz falta. */}
        <button
          type="button"
          className="pv-dispensar"
          onClick={() => aoDispensar(sug)}
          aria-label={`Não tenho interesse em ${sug.titulo}`}
          title="Não tenho interesse"
        >
          ✕
        </button>
      </span>
    </li>
  );
}

export default function ParaVoce() {
  const user = useStore((s) => s.user);
  const obras = useStore((s) => s.obras);
  // O mesmo sinal que põe o esqueleto na Estante: a estante desta conta
  // ainda não chegou (ver `carregarObras`).
  const esperandoEstante = useStore((s) => s.carregando);
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const irParaObra = useStore((s) => s.irParaObra);
  const abrirFicha = useStore((s) => s.abrirFicha);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const userId = user && user.id;

  // Lido uma vez por montagem e mantido em memória: são duas listas
  // pequenas, e reler o armazenamento a cada desenho seria trabalho por
  // trabalho. A chave é a conta (ver `lib/gostos.js`), então trocar de
  // conta remonta com a gaveta certa.
  const [prefs, setPrefs] = useState(() => lerPreferencias(userId));

  // ---------- o filtro é NA TELA, sem consulta nova ----------
  // Os tipos já vieram todos juntos do `useParaVoce` (ver o cabeçalho
  // dele): filtrar é só decidir quais mostrar, na hora, com o que já
  // chegou. `null` é "todos".
  const [filtroTipo, setFiltroTipo] = useState(null);

  // O `useParaVoce` valida o filtro contra os tipos que ele mesmo
  // calcula (ver o cabeçalho dele) — aqui ele só recebe o que a pessoa
  // apertou por último, mesmo que já não exista mais.
  const {
    itens,
    tipos,
    tiposSemPergunta,
    podeRecomendar,
    carregando,
    erro,
    vazio,
    espera,
    trocar,
  } = useParaVoce({
    obras,
    escolhidos: prefs.generos,
    dispensadas: prefs.dispensadas,
    filtroTipo,
    esperandoEstante,
  });

  const guardar = (mudanca) => setPrefs(gravarPreferencias(userId, { ...prefs, ...mudanca }));

  const dispensar = (sug) => {
    const id = String(sug.id);
    guardar({ dispensadas: [...prefs.dispensadas, id] });
    // ---------- desfazer, e não "tem certeza?" ----------
    // O mesmo desenho da exclusão de obra: a ação acontece na hora e o
    // aviso oferece a volta. Perguntar antes de esconder um card seria
    // caro demais para o tamanho da consequência.
    mostrarToast(`"${sug.titulo}" não aparece mais aqui.`, () =>
      setPrefs(
        gravarPreferencias(userId, {
          ...prefs,
          dispensadas: prefs.dispensadas.filter((d) => d !== id),
        })
      )
    );
  };

  const alternarGenero = (g) => {
    const tem = prefs.generos.includes(g);
    const generos = tem ? prefs.generos.filter((x) => x !== g) : [...prefs.generos, g];
    guardar({ generos: generos.slice(-QUANTOS_GENEROS) });
  };

  // Os chips aparecem em dois lugares — no convite de quem ainda não tem
  // base, e no pé da lista de quem escolheu à mão — e são os mesmos.
  // Uma frase só, ou uma por card: ver o comentário junto do desenho.
  const motivos = [...new Set(itens.map((i) => i.motivo))];
  const motivoUnico = motivos.length === 1 ? motivos[0] : null;

  const chips = (rotulo) => (
    <div className="pv-generos" role="group" aria-label={rotulo}>
      {PARA_COMECAR.map((g) => (
        <button
          type="button"
          key={g}
          className={`pv-genero${prefs.generos.includes(g) ? " on" : ""}`}
          aria-pressed={prefs.generos.includes(g)}
          onClick={() => alternarGenero(g)}
        >
          {g}
        </button>
      ))}
    </div>
  );

  // ---------- a estante ainda não chegou ----------
  // Nem convite nem lista: os dois seriam decididos sobre uma estante
  // vazia que não é a da pessoa (ver `esperandoEstante` no
  // `useParaVoce`). O título é o mesmo da lista que vem aí, e o
  // subtítulo espera, porque os tipos dele saem da estante.
  if (esperandoEstante) {
    return (
      <section className="pv">
        <CabecalhoSecao titulo="Recomendadas" nivel={3} />
        <EstadoDaSecao carregando oQue="as sugestões" />
      </section>
    );
  }

  // ---------- sem base para personalizar ----------
  // A seção não some: ela convida. E não se chama "Recomendadas" aqui,
  // porque uma lista escolhida por ninguém não é recomendação nenhuma —
  // a seção alternativa (as populares) continua logo abaixo, com o nome
  // dela.
  if (!podeRecomendar) {
    return (
      <section className="pv">
        {/* "Dá para pular" e não "veja as populares abaixo": a tira de
            baixo pode estar vazia, e prometer uma lista que não existe é
            o defeito que o resto desta tela evita. O convite fala do que
            ele controla — a escolha é opcional. */}
        <CabecalhoSecao
          titulo="O que você quer ver por aqui?"
          nivel={3}
          subtitulo={`Escolha até ${QUANTOS_GENEROS} gêneros e a lista aparece aqui. Dá para pular: nada mais nesta tela depende disso.`}
        />
        {chips("Gêneros que você quer ver")}
      </section>
    );
  }

  // Um tipo só, a mesma frase de sempre. Dois ou três, "mangá/manhwa,
  // anime e livro": a seção deixa de fingir que a estante lê uma coisa
  // só.
  const nomesDosTipos = tipos.map((t) => tipoDe({ tipo: t }).label.toLowerCase());
  // "mangá/manhwa, anime e livro" — a vírgula entre os do meio, e só um
  // "e" antes do último. Com `join(" e ")` cru, três tipos liam "mangá
  // e anime e livro", que ninguém escreve assim.
  const rotuloTipos =
    nomesDosTipos.length > 1
      ? `${nomesDosTipos.slice(0, -1).join(", ")} e ${nomesDosTipos[nomesDosTipos.length - 1]}`
      : nomesDosTipos[0];
  // O filtro só faz sentido quando há o que filtrar: com um tipo só, uma
  // fileira de "Todos" e "Mangá/Manhwa" não decide nada.
  const filtroAtivo = tipos.includes(filtroTipo) ? filtroTipo : null;

  // ---------- e quando não houve o que perguntar, ela DIZ isso ----------
  // Um tipo cujos gêneros não existem na fonte dele (ver
  // `tiposSemPergunta`) volta vazio sem nenhuma consulta ter acontecido.
  // Dizer ali "você já tem ou já dispensou" seria falar da estante da
  // pessoa por causa de um vocabulário que não bateu — e "Buscar novas
  // sugestões" ofereceria repetir uma pergunta que nunca foi feita.
  // Nada a perguntar em tipo NENHUM: aqui "Trocar" é um botão morto —
  // girar a rodada não muda um conjunto vazio de combinações.
  const nadaAPerguntar = tipos.length > 0 && tipos.every((t) => tiposSemPergunta.includes(t));
  const semPergunta = filtroAtivo ? tiposSemPergunta.includes(filtroAtivo) : nadaAPerguntar;
  const rotuloSemPergunta = filtroAtivo
    ? tipoDe({ tipo: filtroAtivo }).label.toLowerCase()
    : rotuloTipos;

  return (
    <section className="pv">
      {/* ---------- o título era "Para você", e o app ficou com dois ----------
          A seção inteira passou a se chamar "For you" (era "Em alta").
          Um bloco "Para você" dentro de uma seção "For you" é o mesmo
          nome escrito em duas línguas, uma dentro da outra — e a
          pessoa não teria como saber se são a mesma coisa.

          "Recomendadas" é o que este bloco É, e o subtítulo logo
          abaixo já diz para quem: "a partir do que você já tem e
          avaliou bem". O arquivo continua `ParaVoce.jsx`; nome de
          arquivo é endereço interno, e trocá-lo não diria nada a
          ninguém de fora. */}
      <CabecalhoSecao
        titulo="Recomendadas"
        nivel={3}
        subtitulo={`De ${rotuloTipos}, a partir do que você já tem e avaliou bem.`}
      >
        {/* ---------- trocar não é "tentar de novo" ----------
            Ele gira as SEMENTES (outras obras suas viram a pergunta) e
            avança a página do catálogo — ou seja, faz uma pergunta
            diferente, e não a mesma esperando outra resposta. É o que
            faltava para quem já viu (ou dispensou) o que estava aqui.

            Mora no encaixe do próprio cabeçalho, como as setas das
            Populares. Ele ficava num flex ao lado, alinhado ao topo de
            um bloco que começa com 22px de margem: o botão flutuava
            acima do título, e o traço de baixo do cabeçalho parava
            antes dele. */}
        {/* Some quando não há pergunta nenhuma a fazer: girar a rodada
            sobre zero combinações devolve o mesmo vazio, e um controle
            que não pode mudar o resultado é pior que controle nenhum.
            Com filtro num tipo sem pergunta ele FICA — os outros tipos
            continuam tendo o que trocar. */}
        {!nadaAPerguntar && (
          <button type="button" className="pv-trocar" onClick={trocar} disabled={carregando}>
            ↻ Trocar
          </button>
        )}
      </CabecalhoSecao>

      {tipos.length > 1 && (
        // ---------- todos os tipos chegam juntos; filtrar é só escolher o que MOSTRAR ----------
        // Nenhum clique aqui refaz a consulta ao catálogo — os tipos já
        // vieram todos juntos (ver o cabeçalho do `useParaVoce`), e o
        // filtro decide, na hora, quais cards aparecem.
        <div className="bcat-tipos pv-filtro-tipos" role="group" aria-label="Filtrar por tipo">
          <button
            type="button"
            className={`bcat-tipo${filtroAtivo ? "" : " on"}`}
            aria-pressed={!filtroAtivo}
            onClick={() => setFiltroTipo(null)}
          >
            Todos
          </button>
          {tipos.map((t) => (
            <button
              type="button"
              key={t}
              className={`bcat-tipo${filtroAtivo === t ? " on" : ""}`}
              aria-pressed={filtroAtivo === t}
              onClick={() => setFiltroTipo(t)}
            >
              <IconeTipo tipo={t} aria-hidden="true" />
              {tipoDe({ tipo: t }).label}
            </button>
          ))}
        </div>
      )}

      {/* ---------- a mesma frase seis vezes não é ênfase, é ruído ----------
          Quando só um gênero teve base, os seis cards carregavam a mesma
          linha em itálico. Ela continua sendo a regra que trouxe a lista
          — só que dita uma vez, no lugar onde uma frase sobre a lista
          inteira pertence. */}
      {motivoUnico && <p className="pv-motivo pv-motivo-lista">{motivoUnico}</p>}

      {semPergunta ? (
        // ---------- vem ANTES do erro e da pausa, e por quê ----------
        // `erro` e `espera` são da SEÇÃO: falha de outro tipo, ou o 429
        // que o AniList pediu. Nenhum dos dois descreve um tipo para o
        // qual requisição nenhuma saiu — e os dois oferecem "tentar de
        // novo", que aqui não pode dar em nada. Filtrado num tipo sem
        // pergunta, a verdade dele vem primeiro.
        //
        // Não espera o `carregando` também: não há o que carregar para
        // este tipo, e um giro antes da mesma frase é só um giro.
        <p className="alta-estado label-hint">
          Nenhum gênero da sua estante existe no catálogo de {rotuloSemPergunta} — não houve o que
          perguntar aqui. Os outros tipos continuam valendo.
        </p>
      ) : carregando || erro ? (
        // A mesma peça das outras listas desta tela, com o mesmo
        // "Tentar novamente" e o mesmo texto próprio para quem está sem
        // conexão — ver `EstadoDaSecao`.
        <EstadoDaSecao carregando={carregando} erro={erro} aoTentar={trocar} oQue="as sugestões" />
      ) : vazio && espera > 0 ? (
        // ---------- pausa do catálogo NÃO é "você já tem tudo" ----------
        // O 429 volta como lista vazia (ver `porGeneroNaRede`), e sem
        // esta linha a seção diria que você já tem ou já dispensou as
        // populares desses gêneros — uma frase sobre a SUA estante, dita
        // por causa de um limite de requisição do catálogo.
        <p className="alta-estado label-hint">
          O catálogo pediu uma pausa de {espera}s. As sugestões voltam daqui a pouco.
        </p>
      ) : vazio ? (
        <p className="alta-estado label-hint">
          Sem sugestão nova por ora — você já tem (ou já dispensou) o que este gênero devolveu.{" "}
          {/* O mesmo "trocar" do cabeçalho, com a palavra que cabe aqui:
              quem dispensou tudo não quer "trocar", quer que apareça
              alguma coisa. A ação é a mesma — outra rodada, outra
              página do catálogo. */}
          <button type="button" className="alta-tentar" onClick={trocar}>
            Buscar novas sugestões
          </button>
        </p>
      ) : (
        <ul className="pv-lista">
          {itens.map((item) => (
            <Sugestao
              key={item.sug.id}
              item={item}
              motivo={motivoUnico ? null : item.motivo}
              // Sempre `null`: o que já está na estante é removido antes
              // de chegar aqui (ver `useParaVoce`). Adicionar uma obra faz
              // o card SAIR da lista no desenho seguinte — a confirmação
              // fica no aviso, que já leva para a obra na estante.
              obra={null}
              aoAdicionar={adicionarDoCatalogo}
              aoAbrir={irParaObra}
              aoAbrirFicha={(s) => abrirFicha(midiaDaSugestao(s, item.tipo))}
              aoDispensar={dispensar}
            />
          ))}
        </ul>
      )}

      {/* Os gêneros escolhidos à mão continuam trocáveis depois: quem
          marcou "Terror" no primeiro dia pode não querer mais. */}
      {prefs.generos.length > 0 && chips("Gêneros que você escolheu")}
    </section>
  );
}
