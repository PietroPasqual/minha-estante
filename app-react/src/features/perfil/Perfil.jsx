import { useCampos } from "../../store/useCampos";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import HeroCard from "./HeroCard";
import StreakCard from "./StreakCard";
import TituloCard from "./TituloCard";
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
import ApoioCard from "./ApoioCard";
import ConfiguracoesTab from "./ConfiguracoesTab";
import { agruparStats } from "./statsPerfil";
import { estiloDeAcento } from "../../lib/paletaPerfil";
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

  const amigosCount = amizades.filter((a) => a.status === "aceita").length;
  const animeStats = agruparStats(obras, TIPOS_ANIME);
  const mangaStats = agruparStats(obras, TIPOS_MANGA);

  return (
    <div className={`perfil-page ${destaque ? "tem-acento" : ""}`} style={destaque}>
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
          {/* Logo depois do Hero, e antes de tudo o mais: a vitrine é
              parte de quem a pessoa é, não do acervo dela. Some sozinha
              quando não há nada escolhido — ver DestaquesCard.jsx. */}
          <DestaquesCard
            ids={perfil && perfil.destaques}
            obras={obras}
            aoAbrir={(o) => abrirForm(o)}
          />
          <StreakCard />
          <TituloCard />
          {/* logo depois da sequência: os dois respondem "o que está
              acontecendo agora", antes dos números do acervo inteiro */}
          <NoArCard />
          {/* Depois do "No ar" porque é essa a ordem padrão da família,
              e ela é a mesma lista do `modulos.js` — o dia em que a
              Etapa 8 deixar arrastar, é dela que o padrão sai. */}
          <LendoAgoraCard
            obras={obras}
            leituras={leituras}
            escolhida={perfil && perfil.lendo_agora}
            ordem={perfil && perfil.ordem_modulos}
            aoAbrir={(o) => abrirForm(o)}
          />
          {/* Fecha a família 1: é a última peça de "quem você é e o que
              está acontecendo", e a única que não tem regra automática
              nenhuma — por isso é a única com estado vazio. */}
          <ObraDaVezCard
            obras={obras}
            escolhida={perfil && perfil.obra_da_vez}
            ordem={perfil && perfil.ordem_modulos}
            aoAbrir={(o) => abrirForm(o)}
          />

          {/* ---------- família 2: o acervo ----------
              A ordem de dentro é a de sempre, e ela é deliberada (ver o
              comentário da grade em perfil.css): os números dizem
              "quanto", o diário diz "quando", e os dois olham para trás,
              ao contrário da sequência e do No ar. */}
          <section className="perfil-zona">
            {/* ---------- sem recolher AQUI, e é decisão ----------
                A versão anterior recolhia a zona inteira por este
                cabeçalho, porque os módulos ainda não recolhiam sozinhos.
                Agora cada um tem o próprio botão (ver `Modulo.jsx`), e
                manter os dois seria oferecer quase a mesma coisa duas
                vezes na mesma tela, a 40px de distância — que é a mesma
                objeção que tirou o "⋯ Mais" do PC quando o rail passou a
                dar os mesmos quatro caminhos.
                O cabeçalho FICA: sem ele, a troca de peso entre as
                famílias acontece sem ninguém anunciar, e o olho não sabe
                se aquilo é hierarquia ou inconsistência. */}
            <CabecalhoSecao
              titulo="Acervo"
              id="perfil-acervo"
              subtitulo={obras.length === 1 ? "1 obra" : `${obras.length} obras`}
            />
            <div className="perfil-zona-corpo" id="perfil-acervo-corpo">
              <StatsCard
                titulo="Anime, séries & filmes"
                dados={animeStats}
                tipoRef={{ tipo: "anime" }}
              />
              <StatsCard
                titulo="Mangá & livros"
                cor="alt"
                dados={mangaStats}
                tipoRef={{ tipo: "manga" }}
              />
              <DiarioCard obras={obras} />
              <FavoritosCard obras={obras} />
              <AmigosCard />
              {/* As duas vitrines do acervo, na ordem do `modulos.js`.
                  Depois dos amigos porque as duas olham para trás, como
                  os números e o diário — e não para o agora. */}
              <MaratonaCard
                dono={user && user.id}
                obras={obras}
                leituras={leituras}
                ordem={perfil && perfil.ordem_modulos}
              />
              <ListaDestaqueCard
                share={perfil && perfil.lista_destaque}
                ordem={perfil && perfil.ordem_modulos}
                meu
              />
            </div>
          </section>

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
