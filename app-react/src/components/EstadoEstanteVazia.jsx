import { IconBusca, IconEstrela, IconCaixa, IconLivroAberto } from "./Icons";
import "./estado-estante-vazia.css";

// Um mesmo estado vazio para a estante e para os exemplos públicos.
// A ação pertence à tela: limpar filtros nunca reinicia as obras.
export default function EstadoEstanteVazia({
  titulo = "Nenhuma história por aqui.",
  linha = "Nenhuma obra combina com esta seleção. Tente outro nome ou remova um dos filtros.",
  etiqueta = "Sua estante",
  variante = "busca",
  acao,
  nota,
  className = "",
}) {
  const Icone =
    { busca: IconBusca, favoritos: IconEstrela, arquivo: IconCaixa, status: IconLivroAberto }[
      variante
    ] || IconBusca;
  return (
    <section className={`estante-vazio ${className}`.trim()} aria-label={titulo}>
      <div className="estante-vazio-ilustracao" aria-hidden="true">
        <span>
          <Icone />
        </span>
        <i />
        <i />
        <i />
      </div>
      <div className="estante-vazio-conteudo">
        <p className="estante-vazio-etiqueta">{etiqueta}</p>
        <h3 className="display">{titulo}</h3>
        <p className="estante-vazio-linha">{linha}</p>
        {acao && (
          <button type="button" className="vazio-acao" onClick={acao.onClick}>
            {acao.rotulo}
          </button>
        )}
        {nota && <p className="estante-vazio-nota">{nota}</p>}
      </div>
    </section>
  );
}
