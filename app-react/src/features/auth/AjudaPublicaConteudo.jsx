import { GUIA, textoCompleto } from "../../lib/guia";
import DadosPublicos from "./DadosPublicos";
import PrimeirosPassos from "./PrimeirosPassos";
import "./publico.css";

const quemPodeVer = {
  titulo: "Quem pode ver minha estante?",
  resposta: textoCompleto(GUIA.find((item) => item.nome === "Quem vê sua estante")),
  extra:
    "Se você ativar a estante pública ou compartilhar uma lista por link, quem receber esse link poderá ver o conteúdo sem entrar. O link da estante pública pode ser desativado ou renovado em Perfil › Configurações › Privacidade.",
};

export default function AjudaPublicaConteudo({ secao, aoVerDados }) {
  return secao === "dados" ? (
    <DadosPublicos visibilidade={quemPodeVer} />
  ) : (
    <PrimeirosPassos visibilidade={quemPodeVer} aoVerDados={aoVerDados} />
  );
}
