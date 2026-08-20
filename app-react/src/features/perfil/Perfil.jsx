import { useCampos } from "../../store/useCampos";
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
          <HeroCard amigosCount={amigosCount} obrasCount={obras.length} />
          <StreakCard />
          <TituloCard />
          {/* logo depois da sequência: os dois respondem "o que está
              acontecendo agora", antes dos números do acervo inteiro */}
          <NoArCard />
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
          {/* depois dos números do acervo e antes dos favoritos: os
              números dizem "quanto", o diário diz "quando" — e os dois
              olham para trás, ao contrário da sequência e do No ar */}
          <DiarioCard obras={obras} />
          <FavoritosCard obras={obras} />
          <AmigosCard />
          {/* por último de propósito: fica depois de tudo que a pessoa
              veio ver, e não interrompe nada */}
          <ApoioCard />
        </>
      )}
    </div>
  );
}
