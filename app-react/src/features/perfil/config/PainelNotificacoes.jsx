import CabecalhoPainel from "./CabecalhoPainel";
import AvisosCard from "../AvisosCard";

// ---------- Painel: Notificações ----------
// Só o aviso de capítulo novo — é tudo que o app sabe avisar hoje. O
// cartão se esconde sozinho quando o navegador não suporta notificação,
// e a linha do índice some junto (ver `IndiceConfig.jsx`): um painel que
// abre vazio é pior do que uma categoria a menos.
export default function PainelNotificacoes() {
  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Notificações" />
      <AvisosCard />
    </div>
  );
}
