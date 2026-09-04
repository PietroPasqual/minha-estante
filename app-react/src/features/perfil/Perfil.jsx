import { useState } from "react";
import { useCampos } from "../../store/useCampos";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import { escrever, ler } from "../../lib/armazenamento";
import HeroCard from "./HeroCard";
import StreakCard from "./StreakCard";
import TituloCard from "./TituloCard";
import NoArCard from "./NoArCard";
import StatsCard from "./StatsCard";
import DiarioCard from "./DiarioCard";
import FavoritosCard from "./FavoritosCard";
import AmigosCard from "./AmigosCard";
import ApoioCard from "./ApoioCard";
import ConfiguracoesTab from "./ConfiguracoesTab";
import { agruparStats } from "./statsPerfil";
import "./perfil.css";

const TIPOS_ANIME = ["anime", "serie", "dorama", "filme"];
const TIPOS_MANGA = ["manga", "livro"];

// ---------- Página: Perfil (seu cantinho) ----------
// Uma seção própria, no mesmo nível de Estante e Social — não um modal.
// Aba "Perfil": vitrine com dados reais. Aba "Configurações": conta.
export default function Perfil() {
  const { obras, amizades, setSecao, abaPerfil, setAbaPerfil } = useCampos(
    "obras",
    "amizades",
    "setSecao",
    "abaPerfil",
    "setAbaPerfil"
  );

  // ---------- recolher o acervo, e lembrar disso ----------
  // Estado local mais `localStorage`, e não a loja: nada fora desta tela
  // precisa saber se os módulos estão abertos, e pôr na loja faria todo
  // assinante redesenhar a cada toque. É a mesma escolha que a paleta de
  // comandos e a `.tagbar` já fazem.
  //
  // ---------- e por que a zona inteira, e não módulo a módulo ----------
  // O documento pede "módulos recolhíveis". Cada módulo do acervo já
  // carrega o próprio título dentro do cartão (`.perfil-section-title`),
  // então dar um `CabecalhoSecao` a cada um poria DOIS títulos por
  // módulo — e tirar o de dentro é mexer em cinco componentes que têm
  // teste de conteúdo, sem ganho para quem só quer a família fechada.
  //
  // O que se perde: fechar só o Diário e deixar os números abertos. O
  // caminho, se isso for pedido, é converter cada cartão para o
  // `CabecalhoSecao` de uma vez, não meio a meio.
  const [acervoRecolhido, setAcervoRecolhido] = useState(
    () => ler("perfil:acervo-recolhido") === "1"
  );
  const alternarAcervo = () => {
    const novo = !acervoRecolhido;
    setAcervoRecolhido(novo);
    escrever("perfil:acervo-recolhido", novo ? "1" : "0");
  };

  const amigosCount = amizades.filter((a) => a.status === "aceita").length;
  const animeStats = agruparStats(obras, TIPOS_ANIME);
  const mangaStats = agruparStats(obras, TIPOS_MANGA);

  return (
    <div className="perfil-page">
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
          <StreakCard />
          <TituloCard />
          {/* logo depois da sequência: os dois respondem "o que está
              acontecendo agora", antes dos números do acervo inteiro */}
          <NoArCard />

          {/* ---------- família 2: o acervo ----------
              A ordem de dentro é a de sempre, e ela é deliberada (ver o
              comentário da grade em perfil.css): os números dizem
              "quanto", o diário diz "quando", e os dois olham para trás,
              ao contrário da sequência e do No ar. */}
          <section className="perfil-zona">
            <CabecalhoSecao
              titulo="Acervo"
              id="perfil-acervo"
              subtitulo={obras.length === 1 ? "1 obra" : `${obras.length} obras`}
              recolhido={acervoRecolhido}
              onAlternar={alternarAcervo}
            />
            {/* `hidden` e não `display: none` no CSS: o atributo tira o
                bloco da árvore de acessibilidade junto, que é o que
                "recolhido" quer dizer para quem lê a tela. Escondê-lo só
                visualmente deixaria o leitor de tela anunciando cinco
                módulos que a pessoa acabou de fechar. */}
            <div className="perfil-zona-corpo" id="perfil-acervo-corpo" hidden={acervoRecolhido}>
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
