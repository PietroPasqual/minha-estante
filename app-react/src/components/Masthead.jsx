import { useStore } from "../store/useStore";
import { IconGuia, IconEngrenagem, IconChama } from "./Icons";

// ---------- Cabeçalho ----------
// Os ids user-badge-label e user-name são usados pelo CSS (herdado do
// app atual) para estilizar o nome — sem eles o texto fica sem cor.
export default function Masthead() {
  // seletores por campo: o cabeçalho está em toda tela, e assinar a loja
  // inteira o redesenhava a cada toast e a cada capítulo marcado
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const abrirPerfil = useStore((s) => s.abrirPerfil);
  const abrirGuia = useStore((s) => s.abrirGuia);
  const streak = useStore((s) => s.streak);

  const nome = perfil?.display_name || user?.user_metadata?.display_name || "Leitor";

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1 className="display">
          Estanty
          <span className="bar" />
        </h1>
        <div className="user-row">
          <span className="user-badge">
            <span className="user-badge-label" id="user-badge-label">
              Leitor
            </span>
            <span id="user-name" className="display">
              {nome}
            </span>
          </span>
          {streak.atual > 0 && (
            <button
              className="streak-chip-mini"
              onClick={abrirPerfil}
              title={`${streak.atual} dia${streak.atual === 1 ? "" : "s"} seguidos lendo — veja no Perfil`}
            >
              <span className={`chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
                <IconChama />
              </span>{" "}
              {streak.atual}
            </button>
          )}
          <span className="spacer" />
          {/* ---------- por que não há mais um "Sair" aqui ----------
              Sair da conta já mora no Perfil, em Configurações ("Sair da
              conta", com a mesma confirmação de fila pendente). Ter os
              dois deixava o cabeçalho do PC com uma porta que o celular
              nunca teve: lá estes botões são `desktop-only` e quem sai,
              sai pelo Perfil — que o BottomNav abre.
              Então o caminho passa a ser UM só, igual nos dois. E o
              cabeçalho perde o botão mais perigoso da tela, que ficava
              a um dedo de distância de "Perfil". */}
          <span className="user-actions">
            <button className="logout-btn" onClick={abrirGuia}>
              <IconGuia /> Guia
            </button>
            <button className="logout-btn desktop-only" onClick={abrirPerfil}>
              <IconEngrenagem /> Perfil
            </button>
          </span>
        </div>
      </div>
    </header>
  );
}
