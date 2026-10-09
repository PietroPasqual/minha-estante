import { CardConteudo } from "../../components/Card";
import { CAPAS_DEMONSTRACAO } from "./capasDemonstracao";

// O cartão é o do aplicativo. As ações pertencem exclusivamente à demo.
export default function CardDemonstracao({ obra, acoes, confirmando }) {
  return (
    <CardConteudo
      obra={{ ...obra, cover_url: CAPAS_DEMONSTRACAO[obra.tipo] }}
      className="demo-card"
      atualizacao="Dados de exemplo"
      capaAlt={`Ilustração de exemplo para ${obra.name}`}
      permitirSelecao={false}
      confirmando={confirmando}
      acoes={acoes}
    />
  );
}
