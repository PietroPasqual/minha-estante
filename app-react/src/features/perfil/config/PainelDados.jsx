import CabecalhoPainel from "./CabecalhoPainel";
import BackupCard from "../BackupCard";
import ImportarCard from "../ImportarCard";
import CapasCard from "../CapasCard";
import ListasOrfasCard from "../ListasOrfasCard";

// ---------- Painel: Seus dados ----------
// O que entra e sai do app: backup, importação de outro site, as capas
// que faltam e as listas publicadas que perderam a coleção. Cada cartão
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

      {/* Some sozinho quando não há órfã, então não leva divisor próprio:
          um <hr> solto acima de nada é pior do que a falta dele. Mora
          aqui, e não em Privacidade ao lado da Estante pública, porque a
          pergunta dele é "o que sobrou dos meus dados", não "quem me vê". */}
      <ListasOrfasCard />
    </div>
  );
}
