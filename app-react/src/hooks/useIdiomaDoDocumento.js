import { useEffect } from "react";
import { useStore } from "../store/useStore";
import { tagDeIdioma } from "../lib/i18n";

// ---------- o `<html lang>` acompanha o idioma ----------
// O `index.html` nasce com `lang="pt-BR"` fixo, e isso estava certo
// enquanto o app era só português — mas ele nunca mudava. Quem punha a
// navegação em inglês continuava com a página declarada em português, e
// o leitor de tela lia "Shelf", "Profile" e "Guide" com fonética
// portuguesa. Justamente para quem o `lang` existe.
//
// Vale sozinho, independente de a tradução fechar ou não: é uma linha
// que conserta a pronúncia, o que o buscador entende da página e a
// oferta de tradução automática do navegador.
//
// Mora num hook, e não no `main.jsx`, porque precisa REAGIR: o idioma é
// um campo da loja, não um valor lido uma vez na abertura.
export function useIdiomaDoDocumento() {
  const idioma = useStore((s) => s.idioma);

  useEffect(() => {
    document.documentElement.lang = tagDeIdioma(idioma);
  }, [idioma]);
}
