import { useEffect } from "react";
import "./malPerfil.css";
import UserProfileHeader from "./UserProfileHeader";
import ProfileHeroCard from "./ProfileHeroCard";
import StatsCard from "./StatsCard";
import FavoritesTabsCard from "./FavoritesTabsCard";
import FriendsGridCard from "./FriendsGridCard";
import ListUpdatesCard from "./ListUpdatesCard";
import CommentsCard from "./CommentsCard";
import SimplifiedFooter from "./SimplifiedFooter";
import MalBottomNav from "./MalBottomNav";
import {
  usuario, animeStats, mangaStats, personagensFavoritos, pessoasFavoritas,
  amigos, atualizacoesLista, comentarios, linksSociais, linksSite,
} from "./malData";

// ---------- Página: Perfil do usuário, com layout inspirado no MyAnimeList ----------
export default function PerfilMAL() {
  // o body global tem seu próprio padding e fundo (tema claro/escuro do
  // resto do site); sem isto eles aparecem como uma faixa sob esta página
  useEffect(() => {
    document.body.classList.add("mal-body");
    return () => document.body.classList.remove("mal-body");
  }, []);

  return (
    <div className="mal-root">
      <UserProfileHeader />
      <div className="mal-page">
        <ProfileHeroCard usuario={usuario} />

        <StatsCard
          titulo="Estatísticas de anime"
          handle={animeStats.handle}
          dias={animeStats.dias}
          media={animeStats.media}
          contagens={animeStats.contagens}
          onVerDetalhes={() => {}}
        />

        <StatsCard
          titulo="Estatísticas de mangá"
          handle={mangaStats.handle}
          dias={mangaStats.dias}
          media={mangaStats.media}
          contagens={mangaStats.contagens}
          onVerDetalhes={() => {}}
        />

        <FavoritesTabsCard personagens={personagensFavoritos} pessoas={pessoasFavoritas} />
        <FriendsGridCard amigos={amigos} />
        <ListUpdatesCard atualizacoes={atualizacoesLista} />
        <CommentsCard comentarios={comentarios} />
        <SimplifiedFooter linksSociais={linksSociais} linksSite={linksSite} />
      </div>
      <MalBottomNav />
    </div>
  );
}
