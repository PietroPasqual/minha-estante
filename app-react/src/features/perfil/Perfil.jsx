import { Fragment } from "react";
import { useCampos } from "../../store/useCampos";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import HeroCard from "./HeroCard";
import StreakCard from "./StreakCard";
import TituloCard from "./TituloCard";
import BotaoEditar from "./BotaoEditar";
import NoArCard from "./NoArCard";
import LendoAgoraCard from "./LendoAgoraCard";
import ObraDaVezCard from "./ObraDaVezCard";
import MaratonaCard from "./MaratonaCard";
import ListaDestaqueCard from "./ListaDestaqueCard";
import StatsCard from "./StatsCard";
import DiarioCard from "./DiarioCard";
import FavoritosCard from "./FavoritosCard";
import DestaquesCard from "./DestaquesCard";
import AmigosCard from "./AmigosCard";
import DepoimentosCard from "./DepoimentosCard";
import ApoioCard from "./ApoioCard";
import ConfiguracoesTab from "./ConfiguracoesTab";
import { agruparStats } from "./statsPerfil";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { modulosVisiveis } from "./modulos";
import { useAlvenaria } from "./alvenaria";
import "./perfil.css";

const TIPOS_ANIME = ["anime", "serie", "dorama", "filme"];
const TIPOS_MANGA = ["manga", "livro"];

// ---------- Página: Perfil (seu cantinho) ----------
// Uma seção própria, no mesmo nível de Estante e Social — não um modal.
// Aba "Perfil": vitrine com dados reais. Aba "Configurações": conta.
export default function Perfil() {
  const { obras, amizades, setSecao, abaPerfil, setAbaPerfil, perfil, abrirForm, leituras, user } =
    useCampos(
      "obras",
      "amizades",
      "setSecao",
      "abaPerfil",
      "setAbaPerfil",
      "perfil",
      "abrirForm",
      "leituras",
      "user"
    );

  // ---------- por que esta tela repete o que a raiz já faz ----------
  // Desde que a cor virou o acento do app, quem pinta a tela é o
  // `#app-view` do HomePage.jsx — rail, cabeçalho, conteúdo e barra de
  // baixo, tudo com a cor de quem está aberto. Aqui o valor é o mesmo,
  // então esta linha não muda um pixel no app.
  //
  // Ela fica porque a regra desta base é que TODA superfície que
  // pertence a uma pessoa declara de quem ela é — é o mesmo mecanismo
  // que dá dez acentos a um feed de dez autores, e é o que faz esta tela
  // continuar correta renderizada sozinha, no teste ou em qualquer lugar
  // que não seja filho daquela raiz. Repetir um valor idêntico é
  // idempotente; depender de um ancestral distante não é.
  //
  // `tem-acento` no contêiner, e nunca no `<html>`: é o que permite a um
  // cartão de post redefinir o acento dentro de si sem alcançar a tela
  // em volta.
  const destaque = estiloDeAcento(perfil && perfil.cor_destaque);
  // No PC, cada cartão ocupa só a altura que tem: sem isto, o vizinho
  // baixo de um cartão alto fica com o resto da fileira em branco.
  const alvenaria = useAlvenaria();

  const amigosCount = amizades.filter((a) => a.status === "aceita").length;
  const animeStats = agruparStats(obras, TIPOS_ANIME);
  const mangaStats = agruparStats(obras, TIPOS_MANGA);

  // ---------- Etapa 8: os blocos saem de um mapa, e não do JSX ----------
  // Antes eles estavam escritos na sequência, um embaixo do outro, e a
  // ordem da tela era a ordem do arquivo. Agora a ordem vem de
  // `ordem_modulos`, então o JSX precisa ser endereçável por id.
  //
  // Um objeto, e não um `switch` nem um componente por id: as props de
  // cada bloco são diferentes umas das outras (uns querem `obras`,
  // outros `leituras`, outros nada), e passá-las por uma interface comum
  // obrigaria todo bloco a receber tudo. Aqui cada um continua recebendo
  // exatamente o que usa, e isso fica visível.
  const ordem = perfil && perfil.ordem_modulos;
  const blocos = {
    destaques: (
      <DestaquesCard
        ids={perfil && perfil.destaques}
        obras={obras}
        aoAbrir={(o) => abrirForm(o)}
        acao={<BotaoEditar campo="g-destaques" rotulo="Trocar os destaques" />}
      />
    ),
    streak: <StreakCard />,
    titulo: <TituloCard />,
    "no-ar": <NoArCard />,
    "lendo-agora": (
      <LendoAgoraCard
        obras={obras}
        leituras={leituras}
        escolhida={perfil && perfil.lendo_agora}
        ordem={ordem}
        acao={<BotaoEditar campo="g-lendo-agora" rotulo="Trocar o Lendo agora" />}
        aoAbrir={(o) => abrirForm(o)}
      />
    ),
    "obra-da-vez": (
      <ObraDaVezCard
        obras={obras}
        escolhida={perfil && perfil.obra_da_vez}
        ordem={ordem}
        acao={<BotaoEditar campo="g-obra-da-vez" rotulo="Trocar a obra da vez" />}
        aoAbrir={(o) => abrirForm(o)}
      />
    ),
    "stats-anime": (
      <StatsCard titulo="Anime, séries & filmes" dados={animeStats} tipoRef={{ tipo: "anime" }} />
    ),
    "stats-manga": (
      <StatsCard titulo="Mangá & livros" cor="alt" dados={mangaStats} tipoRef={{ tipo: "manga" }} />
    ),
    diario: <DiarioCard obras={obras} />,
    favoritos: <FavoritosCard obras={obras} />,
    amigos: <AmigosCard />,
    maratona: (
      <MaratonaCard
        dono={user && user.id}
        obras={obras}
        leituras={leituras}
        ordem={ordem}
        acao={<BotaoEditar campo="g-maratona" rotulo="Configurar a maior maratona" />}
      />
    ),
    "lista-destaque": (
      <ListaDestaqueCard
        share={perfil && perfil.lista_destaque}
        ordem={ordem}
        meu
        acao={<BotaoEditar campo="g-lista-destaque" rotulo="Trocar a lista em destaque" />}
      />
    ),
    // `meu`: o dono vê as abas de moderação. Ninguém escreve no próprio
    // perfil, então `podeEscrever` fica no padrão (falso).
    depoimentos: <DepoimentosCard dono={user && user.id} ordem={ordem} meu />,
  };

  // ---------- por que `flatMap`, e não `map` ----------
  // Um id da lista fechada pode não ter bloco (o banco aceita ids que
  // uma versão mais nova do app conhece e esta ainda não). `map`
  // devolveria `undefined` no meio do array e o React desenharia um
  // buraco; `flatMap` com `[]` não deixa rastro.
  const desenhar = (familia) =>
    modulosVisiveis(ordem, familia).flatMap((id) =>
      blocos[id] ? [<Fragment key={id}>{blocos[id]}</Fragment>] : []
    );

  const doAcervo = desenhar("acervo");

  return (
    <div
      ref={alvenaria}
      className={`perfil-page ${classeDeAcento(perfil && perfil.cor_destaque)}`}
      style={destaque}
    >
      <div className="perfil-topbar-row">
        <button className="perfil-voltar" onClick={() => setSecao("lib")}>
          ← Estante
        </button>
        <div className="perfil-tabs" role="tablist">
          <button
            className={`perfil-tab ${abaPerfil === "perfil" ? "ativa" : ""}`}
            role="tab"
            aria-selected={abaPerfil === "perfil"}
            onClick={() => setAbaPerfil("perfil")}
          >
            Perfil
          </button>
          <button
            className={`perfil-tab ${abaPerfil === "config" ? "ativa" : ""}`}
            role="tab"
            aria-selected={abaPerfil === "config"}
            onClick={() => setAbaPerfil("config")}
          >
            Configurações
          </button>
        </div>
      </div>

      {abaPerfil === "config" ? (
        <ConfiguracoesTab />
      ) : (
        <>
          {/* ---------- família 1: identidade e momento ----------
              Quem a pessoa é e o que está acontecendo agora. Sem
              cabeçalho de zona: o Hero JÁ é o cabeçalho — nome, foto e
              os números dela. Um "Você" escrito acima disso seria dizer
              duas vezes. */}
          <HeroCard amigosCount={amigosCount} obrasCount={obras.length} />

          {desenhar("identidade")}

          {/* ---------- família 2: o acervo ----------
              A ordem de dentro deixou de ser a deste arquivo: ela vem de
              `ordem_modulos` (Etapa 8). O que continua fixo é a DIVISÃO
              entre as duas famílias — os números olham para trás, ao
              contrário da sequência e do No ar, e um módulo não
              atravessa a fronteira nem pelo modal.

              A zona inteira some quando não sobra bloco nenhum: um
              cabeçalho "Acervo" sozinho, seguido de nada, é a tela
              anunciando uma seção vazia. */}
          {doAcervo.length > 0 && (
            <section className="perfil-zona">
              {/* ---------- sem recolher AQUI, e é decisão ----------
                  A versão anterior recolhia a zona inteira por este
                  cabeçalho, porque os módulos ainda não recolhiam
                  sozinhos. Agora cada um tem o próprio botão (ver
                  `Modulo.jsx`), e manter os dois seria oferecer quase a
                  mesma coisa duas vezes na mesma tela, a 40px de
                  distância.
                  O cabeçalho FICA: sem ele, a troca de peso entre as
                  famílias acontece sem ninguém anunciar, e o olho não
                  sabe se aquilo é hierarquia ou inconsistência. */}
              <CabecalhoSecao
                titulo="Acervo"
                id="perfil-acervo"
                subtitulo={obras.length === 1 ? "1 obra" : `${obras.length} obras`}
              />
              <div className="perfil-zona-corpo" id="perfil-acervo-corpo">
                {doAcervo}
              </div>
            </section>
          )}

          {/* ---------- família 3: manutenção ----------
              Por último de propósito: fica depois de tudo que a pessoa
              veio ver, e não interrompe nada. O resto desta família mora
              na aba Configurações. */}
          <ApoioCard />
        </>
      )}
    </div>
  );
}
