import { useState } from "react";
import { useStore } from "../../store/useStore";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import Capa from "../../components/Capa";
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

function Sugestao({ item, motivo, tipo, obra, aoAdicionar, aoAbrir, aoAbrirFicha, aoDispensar }) {
  const { sug } = item;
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

  const { itens, tipo, podeRecomendar, carregando, erro, vazio, espera, recarregar } = useParaVoce({
    obras,
    escolhidos: prefs.generos,
    dispensadas: prefs.dispensadas,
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

  // ---------- sem base para personalizar ----------
  // A seção não some: ela convida. E não se chama "Para você" aqui, porque
  // uma lista escolhida por ninguém não é uma recomendação individual — a
  // seção alternativa (as populares) continua logo abaixo, com o nome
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

  return (
    <section className="pv">
      <CabecalhoSecao
        titulo="Para você"
        nivel={3}
        subtitulo={`Populares de ${tipoDe({ tipo }).label.toLowerCase()} nos gêneros que a sua estante mostra.`}
      />
      {/* ---------- a mesma frase seis vezes não é ênfase, é ruído ----------
          Quando só um gênero teve base, os seis cards carregavam a mesma
          linha em itálico. Ela continua sendo a regra que trouxe a lista
          — só que dita uma vez, no lugar onde uma frase sobre a lista
          inteira pertence. */}
      {motivoUnico && <p className="pv-motivo pv-motivo-lista">{motivoUnico}</p>}

      {carregando || erro ? (
        // A mesma peça das outras listas desta tela, com o mesmo
        // "Tentar novamente" e o mesmo texto próprio para quem está sem
        // conexão — ver `EstadoDaSecao`.
        <EstadoDaSecao
          carregando={carregando}
          erro={erro}
          aoTentar={recarregar}
          oQue="as sugestões"
        />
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
          Sem sugestão nova por ora — você já tem (ou já dispensou) as populares desses gêneros.
        </p>
      ) : (
        <ul className="pv-lista">
          {itens.map((item) => (
            <Sugestao
              key={item.sug.id}
              item={item}
              motivo={motivoUnico ? null : item.motivo}
              tipo={tipo}
              // Sempre `null`: o que já está na estante é removido antes
              // de chegar aqui (ver `useParaVoce`). Adicionar uma obra faz
              // o card SAIR da lista no desenho seguinte — a confirmação
              // fica no aviso, que já leva para a obra na estante.
              obra={null}
              aoAdicionar={adicionarDoCatalogo}
              aoAbrir={irParaObra}
              aoAbrirFicha={(s) => abrirFicha(midiaDaSugestao(s, tipo))}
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
