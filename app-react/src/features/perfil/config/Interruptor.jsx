// ---------- liga/desliga com cara de liga/desliga ----------
// Era um chip preto do tamanho de um botão de ação ("MOSTRAR ANOTAÇÕES
// NO CARD"), e três deles seguidos faziam o painel parecer uma fileira de
// ordens. Uma linha com o trilho à direita diz "isto é um ajuste" de
// longe. Continua `<button aria-pressed>`, como os interruptores da
// Privacidade: o leitor de tela anuncia "pressionado" ou não.
export default function Interruptor({ ligado, aoTrocar, children, desabilitado = false }) {
  return (
    <button
      type="button"
      className="interruptor"
      aria-pressed={ligado}
      onClick={aoTrocar}
      disabled={desabilitado}
    >
      <span className="interruptor-texto">{children}</span>
      <span className="interruptor-trilho" aria-hidden="true" />
    </button>
  );
}
