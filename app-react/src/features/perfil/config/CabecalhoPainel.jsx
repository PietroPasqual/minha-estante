import { useEffect, useRef } from "react";
import { useStore } from "../../../store/useStore";
import { useTelaLarga } from "../../../hooks/useTelaLarga";
import { LARGURA_DUPLA } from "./largura";

// ---------- Cabeçalho de um painel de Configurações ----------
// O que o X põe no topo de cada subtela: a seta de voltar e o título.
// Aqui a volta é o MESMO botão `.perfil-voltar` que leva do Perfil para
// a Estante ("← Estante"): um caminho de volta com o mesmo desenho em
// todos os degraus é o que faz a pessoa saber, sem ler, que aquilo é o
// botão de subir um nível.
//
// O X escreve o @nick embaixo do título, e a primeira versão daqui
// também. Saiu a pedido do dono: o @nick já está no cabeçalho do
// Perfil e no campo de Sua conta, e repeti-lo em todo painel — inclusive
// em Aparência, que não tem nada a ver com a conta — era ruído.
//
// ---------- e por que não o `CabecalhoSecao` ----------
// Aquela peça desenha um título de BLOCO dentro de uma tela: régua,
// controle ao lado, recolher. Este é o título de uma TELA, e traz a
// volta — que o `CabecalhoSecao` não tem e não deveria ter, porque um
// bloco não é um lugar de onde se volta.
//
// ---------- o foco vai para o título ao montar ----------
// Trocar o índice pelo painel não é navegação de página para o
// navegador: nada é anunciado, e quem usa leitor de tela fica com o
// foco no `body` (a linha que ele tocou saiu do DOM) sem saber que a
// tela mudou. Focar o `h2` — com `tabIndex={-1}`, para poder receber
// foco sem entrar na ordem do Tab — faz o leitor ler o nome do painel,
// que é exatamente o que aconteceu.
//
// O efeito roda ANTES do da `ConfiguracoesTab` (filho antes do pai), e é
// isso que permite à busca, que quer pousar num campo específico,
// vencer: ela foca depois. Ver `irAoCampo` lá.
export default function CabecalhoPainel({ titulo, onVoltar }) {
  const setPainelConfig = useStore((s) => s.setPainelConfig);
  const tituloRef = useRef(null);
  // No computador o índice fica ao lado (ver `ConfiguracoesTab`), então
  // não há para onde "voltar": a lista já está na tela. O botão some.
  const larga = useTelaLarga(LARGURA_DUPLA);

  useEffect(() => {
    tituloRef.current?.focus();
  }, []);

  // O painel de formulário passa o próprio `onVoltar` para poder
  // perguntar "Descartar alterações?" antes; os outros só fecham.
  const voltar = onVoltar || (() => setPainelConfig(null));

  return (
    <div className="cab-painel">
      {!larga && (
        <button type="button" className="perfil-voltar" onClick={voltar}>
          ← Configurações
        </button>
      )}
      {/* Um `h2` por painel, e é o único: os cartões de dentro têm `h3`
          ou rótulo de grupo, então quem navega por títulos encontra o
          nome do painel e depois os blocos dele, nessa ordem. */}
      <h2 className="cab-painel-titulo display" tabIndex={-1} ref={tituloRef}>
        {titulo}
      </h2>
    </div>
  );
}
