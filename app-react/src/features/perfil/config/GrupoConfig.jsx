import { IconChevronBaixo } from "../../../components/Icons";

// ---------- um grupo recolhível do painel Aparência ----------
// A seção "Sua estante para quem visita" acumulou onze controles numa
// coluna só. Recolhidos, eles viram um índice curto — título e o valor
// de agora ("Carmim", "Anel", "Leitor · 1 insígnia") — e a pessoa abre
// só o que quer mudar. `<details>`, e não estado do React: o navegador
// já dá teclado, leitor de tela e o "aberto" de graça.
//
// A busca e os atalhos ✎ pousam em campos que podem estar aqui dentro
// fechados; o `irAoCampo` (ConfiguracoesTab) abre o grupo antes.
export default function GrupoConfig({ titulo, resumo = null, aberto = false, children }) {
  return (
    <details className="grupo-config" open={aberto || undefined}>
      <summary className="grupo-config-cabeca">
        <span className="grupo-config-textos">
          <span className="grupo-config-titulo">{titulo}</span>
          {resumo && <span className="grupo-config-resumo">{resumo}</span>}
        </span>
        <IconChevronBaixo className="grupo-config-seta" aria-hidden="true" />
      </summary>
      <div className="grupo-config-corpo">{children}</div>
    </details>
  );
}
