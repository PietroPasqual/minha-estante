// ---------- a mensagem da entrada: estado, e não string ----------
// Ela dizia "Email ou senha inválidos", "Entrando…" e "Conta criada!"
// exatamente iguais — 13px, negrito, cor de texto. O CSS até tinha
// `.auth-msg.err` e `.auth-msg.ok` escritos, mas NENHUM DOS DOIS era
// aplicado em lugar nenhum: duas regras mortas desde que nasceram.
// Passaram batido porque o `classes-usadas.js`, que pega justamente esse
// tipo de coisa, só era chamado pelos testes de estante, social e modais.
//
// ---------- e ela não era anunciada ----------
// A `div` não tinha `role` nem `aria-live`. Quem usa leitor de tela
// apertava "Entrar", o pedido falhava, e NADA era dito: o foco continuava
// no botão e a tela, para essa pessoa, não tinha respondido. Mesmo tipo
// de defeito do D24 — não muda pixel, não quebra teste, e só existe para
// quem não olha.
//
// ---------- por que DUAS regiões, e não uma que troca ----------
// Erro interrompe (`assertive`); progresso e sucesso não (`polite`).
// Trocar o `aria-live` ou o `role` do MESMO elemento é justamente o que
// os leitores de tela tratam de forma inconsistente — e uma região
// inserida no DOM junto com o texto pode não ser anunciada nunca. As
// duas nascem com a página e ficam vazias até terem o que dizer, que é o
// mesmo raciocínio já escrito no aviso do @nick, algumas linhas abaixo
// no `AuthScreen`.
//
// ---------- e a forma, não só a cor ----------
// Vermelho e verde são a mesma coisa para quem não distingue os dois. O
// marcador antes do texto (`!`, `✓`, `…`) é o que diz o estado sem
// depender de cor nenhuma.
//
// ---------- e o fim do caminho não é uma linha a mais ----------
// "Conta criada! Confira seu email se for pedido." saía com os mesmos
// 13px de "Entrando…", e as duas não são o mesmo tipo de coisa: uma é
// progresso, a outra é o fim do fluxo — e a única vez em que a pessoa
// precisa SAIR do app para continuar. Quem carrega esse peso é o
// `.auth-msg.ok` no CSS, sem sinalizador nenhum aqui: os dois sucessos
// que esta tela mostra mandam os dois para a caixa de entrada. O porquê
// está no `mensagemDaEntrada.js`.

// O erro tem `id` para os campos poderem apontar para ele com
// `aria-describedby`: quem chega ao campo pelo teclado ouve, ali, o
// motivo de ele estar marcado. A região calma não precisa — nada nela é
// culpa de campo nenhum.
export const ID_DO_ERRO = "auth-erro";

export default function MensagemDaEntrada({ mensagem, erroNoCampo = false }) {
  const ehErro = mensagem?.tipo === "err";
  const calma = ehErro ? null : mensagem;
  const urgente = ehErro ? mensagem : null;
  return (
    // A altura mora no invólucro: mensagem que nasce e some empurraria o
    // botão para debaixo do dedo de quem já estava mirando nele.
    <div className="auth-msg-slot">
      {/* As três classes aparecem ESCRITAS aqui dentro, e não vindas de
          um mapa ou de `${mensagem.tipo}`: o `classes-usadas.js` lê o
          texto do atributo para saber quem usa cada regra, e uma classe
          montada fora dele é invisível — que é justamente como
          `.auth-msg.err` e `.auth-msg.ok` ficaram anos sem dono. O
          `css-da-entrada.test.js` pegou isto no primeiro minuto de vida
          dele, com a `.trabalhando`. */}
      <p
        className={`auth-msg ${calma ? (calma.tipo === "ok" ? "ok" : "trabalhando") : ""}`}
        role="status"
        aria-live="polite"
      >
        {calma?.texto}
      </p>
      <p className="auth-msg err" id={ID_DO_ERRO} role="alert" aria-live="assertive">
        {urgente && (erroNoCampo ? "Revise o campo indicado para continuar." : urgente.texto)}
      </p>
    </div>
  );
}
