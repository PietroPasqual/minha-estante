import CabecalhoPainel from "./CabecalhoPainel";
import BackupCard from "../BackupCard";
import ImportarCard from "../ImportarCard";
import CapasCard from "../CapasCard";
import ListasOrfasCard from "../ListasOrfasCard";

// ---------- Painel: Seus dados ----------
// O que entra e sai do app: backup, importação de outro site, as capas
// que faltam. As pastas agora têm cadastro próprio na estante. Cada cartão
// tem estado e serviço só seus, então não recebe prop nenhuma.
export default function PainelDados() {
  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Seus dados" />

      <BackupCard />

      <ImportarCard />

      {/* Logo abaixo do Importar, e não em outro canto: quem acabou de
          trazer a lista de outro site é exatamente quem fica com obra
          sem capa. O conserto tem de estar onde o problema nasce. */}
      <CapasCard />

      {/* Some sozinho quando não há pasta publicada órfã — por isso sem
          régua própria. É o destino do `g-orfas` da busca. */}
      <ListasOrfasCard />
    </div>
  );
}
