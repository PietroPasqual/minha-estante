import { useEffect, useRef, useState } from "react";
import * as authService from "../../services/authService";
import { nickDisponivel } from "../../services/perfilService";
import { limparNick } from "../../lib/helpers";
import { mensagemDeAuth } from "../../lib/erroAuth";
import { problemaNaSenha, DICA_SENHA, MINIMO_SENHA } from "../../lib/senha";
// A MESMA frase da apresentação, e não uma cópia dela: as duas telas
// dizem a promessa do app, e duas cópias de um texto são duas cópias que
// vão divergir. É o motivo de o `Marca.jsx` existir, escrito no topo
// dele — lá eram cinco cópias do nome.
import { SUBTITULO, TAGLINE } from "../../lib/apresentacao";
import { IconOlho } from "../../components/Icons";
import VitrineEntrada from "./VitrineEntrada";
import { useTelaLarga } from "../../hooks/useTelaLarga";
import Marca from "../../components/Marca";
import MensagemDaEntrada from "./MensagemDaEntrada";
import { erroDeEntrada, okDeEntrada, trabalhandoNaEntrada } from "./mensagemDaEntrada";

// ---------- Tela de entrada (login / criar conta / recuperar) ----------
// `modoInicial` chega da PortaDeEntrada: quem clicou em "Criar conta" na
// apresentação já cai no formulário de cadastro. O padrão continua sendo
// "login", que é o caso de quem abre o app direto.
export default function AuthScreen({ modoInicial = "login" }) {
  // A vitrine do lado direito só existe acima deste piso — ver o
  // comentário junto do JSX, lá embaixo.
  const largo = useTelaLarga(1000);
  const [modo, setModo] = useState(modoInicial); // login | cadastro
  const [nome, setNome] = useState("");
  const [nick, setNick] = useState("");
  // ---------- o veredito carrega o @nick a que pertence ----------
  // Guardar só `livre: true/false` daria a resposta de uma palavra a
  // outra: a conferida de "vago" chegando depois de o campo já dizer
  // "ocupado" pintaria "livre" no @nick errado. Com o nome junto, uma
  // resposta velha simplesmente não casa com o campo e não vale —
  // é o mesmo desenho do `urlQueFalhou` no components/Capa.jsx.
  const [veredito, setVeredito] = useState(null); // { nick, livre } | null
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  // ---------- a troca de modo deixa a pessoa onde ela precisa estar ----------
  // Trocar de modo redesenha o cartão inteiro: dois campos aparecem ou
  // somem, o título muda, o botão muda de texto. O foco, porém, ficava no
  // botão de troca — que agora diz outra coisa. Para quem navega por
  // teclado ou leitor de tela, a tela inteira virou outra e ninguém foi
  // avisado.
  //
  // `null` na primeira montagem, de propósito: só a TROCA leva o foco.
  // Roubar o foco de quem acabou de abrir a página é o defeito oposto, e
  // pior — ela pode estar lendo o título, ou vindo de um gerenciador de
  // senhas.
  //
  // O ANÚNCIO é estado, e não este `ref`: ler `ref.current` durante o
  // desenho é o que a regra `no-access-refs-during-render` proíbe, e com
  // razão — `ref` não é reativo, então o texto poderia sair de uma
  // renderização e não da outra. O `ref` fica só para o efeito, que pode
  // lê-lo à vontade.
  const trocouDeModo = useRef(false);
  const primeiroCampo = useRef(null);
  const [anuncio, setAnuncio] = useState("");
  useEffect(() => {
    if (!trocouDeModo.current) return;
    primeiroCampo.current?.focus();
  }, [modo]);

  // ---------- a conferência acontece enquanto se digita ----------
  // Com espera: cada tecla dispara uma ida ao banco, e digitar "pietro"
  // seriam seis. O atraso junta as teclas numa pergunta só — e o
  // `cancelado` descarta a resposta de uma palavra que já não está no
  // campo, senão a resposta lenta de "pie" chega depois e sobrescreve o
  // veredito de "pietro".
  //
  // Só no cadastro: no login não existe campo de @nick, e o efeito
  // ficaria escutando um estado que ninguém mexe.
  // ---------- três dos cinco estados são CONTA, não memória ----------
  // "não se sabe", "curto demais" e "esperando resposta" saem do que já
  // está na tela: o modo, o tamanho do @nick e se o veredito guardado é
  // sobre ESTE @nick. Guardá-los custaria um `setState` dentro do efeito
  // — o que a regra `set-state-in-effect` aponta, e com razão: seria um
  // segundo desenho a cada tecla para dizer o que o primeiro já sabia.
  const estadoNick =
    modo !== "cadastro" || !nick
      ? null
      : nick.length < 3
        ? "curto"
        : veredito?.nick === nick
          ? veredito.livre
            ? "livre"
            : "ocupado"
          : "olhando";

  // ---------- a regra da senha, conferida enquanto se digita ----------
  // Ela morava só no `placeholder`, ou seja, desaparecia exatamente
  // quando começava a ser necessária: ao digitar o primeiro caractere. E
  // o erro só chegava no envio, depois de tudo preenchido.
  //
  // Conta, e não memória — mesmo desenho dos três estados do @nick, vinte
  // linhas acima: sai do que já está na tela (o modo e o campo), sem um
  // `setState` dentro de efeito para dizer o que o desenho já sabia.
  //
  // Quem julga é o `problemaNaSenha`, e só ele: o que a função aceita é o
  // que a tela diz. Um medidor de força inventaria uma opinião que o
  // servidor não tem.
  const problemaDaSenha = modo === "cadastro" && senha ? problemaNaSenha(senha) : null;

  // ---------- a conferência acontece enquanto se digita ----------
  // Com espera: cada tecla dispararia uma ida ao banco, e digitar
  // "pietro" seriam seis. O atraso junta as teclas numa pergunta só.
  //
  // Só no cadastro, e só com três letras: no login não existe campo de
  // @nick, e perguntar por "pi" gasta uma viagem para um valor que o
  // envio recusa de qualquer jeito.
  useEffect(() => {
    if (modo !== "cadastro" || nick.length < 3) return;
    const t = setTimeout(async () => {
      try {
        setVeredito({ nick, livre: await nickDisponivel(nick) });
      } catch {
        // Sem rede, ou a função ainda fechada ao visitante (o
        // nick-no-cadastro.sql não rodou): fica sem veredito, e o aviso
        // some em vez de acusar "ocupado" um @nick que talvez esteja
        // livre. O cadastro segue, e a reivindicação na primeira sessão
        // confere de novo.
        setVeredito(null);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [nick, modo]);

  const enviar = async (e) => {
    e.preventDefault();

    // A conferida acontece ANTES da rede, e só no cadastro: no login a
    // senha já existe, e recusar aqui trancaria quem criou a conta
    // quando a regra do servidor era outra.
    if (modo === "cadastro") {
      const problema = problemaNaSenha(senha);
      if (problema) {
        // A frase é diferente da que está embaixo do campo, de
        // propósito, e pelo mesmo motivo já escrito no @nick logo
        // abaixo: repetir "precisa ter pelo menos um número" duas vezes
        // na mesma tela faz a pessoa procurar dois problemas. Aqui só se
        // diz por que o botão não fez nada, e para onde olhar.
        //
        // Antes do E4 não havia repetição porque não havia aviso nenhum
        // embaixo do campo — o `problemaNaSenha` só falava no envio. O
        // teste pegou a duplicação no minuto em que ela passou a existir.
        setMsg(erroDeEntrada("Revise a senha para continuar."));
        return;
      }
      // O @nick é opcional — quem não quiser escolher agora escolhe
      // depois, nas Configurações. Mas quem digitou algo tem de sair
      // daqui com um @nick que serve, e não com um que o app vai
      // recusar em silêncio na primeira sessão.
      if (nick && nick.length < 3) {
        setMsg(erroDeEntrada("O @nick precisa ter ao menos 3 caracteres."));
        return;
      }
      if (estadoNick === "ocupado") {
        // A frase é diferente da que está embaixo do campo de propósito:
        // repetir "já está em uso" duas vezes na mesma tela faz a pessoa
        // procurar dois problemas. Aqui só se diz por que o botão não
        // fez nada, e para onde olhar.
        setMsg(erroDeEntrada("Escolha outro @nick para continuar."));
        return;
      }
    }

    setOcupado(true);
    setMsg(trabalhandoNaEntrada(modo === "login" ? "Entrando…" : "Criando sua conta…"));
    try {
      if (modo === "login") {
        await authService.login(email, senha);
      } else {
        await authService.cadastrar(email, senha, nome.trim() || "Leitor", nick);
        setMsg(okDeEntrada("Conta criada! Confira seu email se for pedido."));
      }
    } catch (err) {
      setMsg(erroDeEntrada(mensagemDeAuth(err)));
    } finally {
      setOcupado(false);
    }
  };

  // ---------- recuperar a senha dizia o que fazia depois de fazer ----------
  // O controle era um link cinza no rodapé, e clicá-lo MANDAVA o email na
  // hora, com o que estivesse no campo. Sem dizer que ia mandar, e sem
  // dizer para onde. Com o campo vazio, a resposta era "Digite seu email
  // primeiro" — a pessoa descobria a ordem certa depois de errar.
  //
  // A ação é a mesma; o que muda é ela ser anunciada ANTES. O rótulo diz
  // as duas coisas que faltavam — que vai enviar, e para qual endereço —,
  // e com o campo vazio ele pede o email em vez de deixar clicar para
  // reclamar depois.
  //
  // A guarda continua aqui e continua igual: `recuperarSenha` não é
  // chamado sem endereço. Ela deixou de ser o caminho normal e voltou a
  // ser o que sempre deveria ter sido — a rede de proteção para quem
  // chega pelo teclado ou clica rápido demais.
  const esqueci = async () => {
    if (!email.trim()) {
      setMsg(erroDeEntrada("Preencha o email acima para receber o link."));
      document.getElementById("auth-email")?.focus();
      return;
    }
    try {
      await authService.recuperarSenha(email);
      // O endereço confirmado na resposta: é a única forma de a pessoa
      // saber que o link foi para a caixa certa, e não para um email
      // digitado errado.
      setMsg(okDeEntrada(`Enviamos um link de recuperação para ${email.trim()}.`));
    } catch (err) {
      setMsg(erroDeEntrada(mensagemDeAuth(err, "Não foi possível enviar o link.")));
    }
  };

  return (
    <div id="auth-view">
      <header className="masthead">
        <div className="masthead-inner">
          <Marca />
        </div>
      </header>

      {/* ---------- a segunda região, só no PC ----------
          Renderizada por condição e não escondida por CSS: a vitrine
          monta um `Card` de verdade, que assina uma dúzia de campos da
          loja. Com `display: none` ele continuaria montado no celular,
          assinando e redesenhando, para nunca aparecer. Ver
          hooks/useTelaLarga.js. */}
      <div className={`auth-wrap ${largo ? "com-vitrine" : ""}`}>
        {/* ---------- a promessa, empilhada, na faixa do meio ----------
            Entre 560 e 999px a entrada era um cartão de 420px no meio do
            papel — 380px vazios a 768, 456 a 844. É literalmente a frase
            que motivou a vitrine do PC, e a faixa do meio tinha ficado
            de fora dela.

            Baixar o piso da vitrine foi a primeira ideia, e a medição a
            derrubou: o `Card` dela tem 476px de conteúdo mínimo, então
            ela só cabe ao lado do cartão a partir de 976px. Forçando
            menos que isso ele não transborda — ele CRESCE: 250px de
            altura a 480 de largura, 393px a 268. A 768 a vitrine viraria
            uma torre ao lado de um formulário.

            Então é a mesma promessa, empilhada em vez de ao lado. É
            texto, não componente: pode ser escondida por CSS sem custo
            nenhum, ao contrário da vitrine, que monta `Card` de verdade e
            assina a loja. */}
        <p className="auth-promessa display">{TAGLINE}</p>
        <div className="auth-card">
          <h2 className="display">{modo === "login" ? "Entrar" : "Criar conta"}</h2>
          {/* ---------- e alguém precisa DIZER que a tela mudou ----------
              O foco no primeiro campo resolve para onde ir; não resolve
              o que aconteceu. Esta região é lida por leitor de tela e não
              ocupa pixel nenhum — o `.sr-only` que o BottomNav já usa,
              pelo mesmo motivo: `display: none` sumiria do leitor
              também. Ela existe desde a primeira montagem, senão o
              `aria-live` não anuncia a primeira troca. */}
          <p className="sr-only" role="status" aria-live="polite">
            {anuncio}
          </p>
          <p className="sub">{SUBTITULO}</p>

          <form onSubmit={enviar}>
            {modo === "cadastro" && (
              <div className="field campo-novo">
                {/* Marcado o que é OPCIONAL, e não o que é obrigatório:
                    dos quatro campos, dois são exigidos — asterisco em
                    obrigatório seria ruído na maioria deles. Na tela os
                    quatro eram idênticos, e nada dizia que dá para
                    passar sem estes dois. */}
                <label htmlFor="auth-name">
                  Nome de usuário <span className="label-hint">opcional</span>
                </label>
                <input
                  id="auth-name"
                  ref={primeiroCampo}
                  autoComplete="nickname"
                  maxLength={30}
                  placeholder="Como quer ser chamado?"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>
            )}

            {modo === "cadastro" && (
              <div className="field campo-novo">
                <label htmlFor="auth-nick">
                  Seu @nick{" "}
                  <span className="label-hint">opcional · é assim que amigos te acham</span>
                </label>
                <div className="name-row">
                  <span className="nick-prefix">@</span>
                  <input
                    id="auth-nick"
                    value={nick}
                    /* o mesmo saneador das Configurações: minúsculas,
                       sem acento, só letra/número/underscore, 20 no
                       máximo. Escolher aqui e escolher lá tem de dar no
                       mesmo @nick. */
                    onChange={(e) => setNick(limparNick(e.target.value))}
                    maxLength={20}
                    autoCapitalize="none"
                    autoComplete="off"
                    placeholder="pietro_leitor"
                    aria-describedby="auth-nick-aviso"
                  />
                </div>
                {/* Sempre no DOM, mesmo vazio: um aviso que aparece e
                    some empurra o formulário inteiro para baixo a cada
                    tecla, e o `aria-live` só é anunciado se o elemento
                    já existia quando o texto mudou. */}
                <p
                  className={`auth-aviso ${
                    estadoNick === "ocupado"
                      ? "err"
                      : estadoNick === "livre"
                        ? "ok"
                        : estadoNick === "olhando"
                          ? "trabalhando"
                          : ""
                  }`}
                  id="auth-nick-aviso"
                  aria-live="polite"
                >
                  {estadoNick === "curto" && "Precisa de ao menos 3 caracteres."}
                  {estadoNick === "olhando" && "Conferindo…"}
                  {estadoNick === "livre" && `@${nick} está livre.`}
                  {estadoNick === "ocupado" && `@${nick} já está em uso — escolha outro.`}
                </p>
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                /* No login o primeiro campo é este; no cadastro é o
                   "Nome de usuário", que só existe lá. Cada modo aponta
                   para o SEU primeiro campo — mandar o foco para o email
                   depois de abrir o cadastro pularia os dois campos que
                   acabaram de aparecer. */
                ref={modo === "login" ? primeiroCampo : undefined}
                type="email"
                autoComplete="email"
                required
                placeholder="voce@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              {/* A regra fica na etiqueta, e ali ela NÃO some: no
                  `placeholder` ela desaparecia ao primeiro caractere,
                  que é justamente quando passa a ser necessária. No
                  login ela não aparece — a senha de quem já tem conta é
                  a que é, e cobrar a regra de hoje de uma conta antiga
                  seria dizer que ela está errada. */}
              <label htmlFor="auth-pass">
                Senha {modo === "cadastro" && <span className="label-hint">{DICA_SENHA}</span>}
              </label>
              <div className="pass-wrap">
                <input
                  id="auth-pass"
                  type={verSenha ? "text" : "password"}
                  autoComplete={modo === "login" ? "current-password" : "new-password"}
                  required
                  minLength={MINIMO_SENHA}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  aria-describedby={modo === "cadastro" ? "auth-pass-aviso" : undefined}
                />
                <button
                  type="button"
                  className={`pass-eye ${verSenha ? "on" : ""}`}
                  onClick={() => setVerSenha(!verSenha)}
                  aria-label="Mostrar ou ocultar a senha"
                >
                  <IconOlho />
                </button>
              </div>
              {/* Sempre no DOM no cadastro, como o aviso do @nick e pelos
                  mesmos dois motivos: um aviso que nasce e some empurra
                  o botão para debaixo do dedo, e o `aria-live` só
                  anuncia se o elemento já existia quando o texto mudou.

                  Só o PROBLEMA aparece aqui. Não há "senha ok": a regra
                  continua na etiqueta, e repetir a mesma frase com um
                  visto seria dizer duas vezes a mesma coisa na mesma
                  tela. */}
              {modo === "cadastro" && (
                <p
                  className={`auth-aviso ${problemaDaSenha ? "err" : ""}`}
                  id="auth-pass-aviso"
                  aria-live="polite"
                >
                  {problemaDaSenha}
                </p>
              )}
            </div>

            <MensagemDaEntrada mensagem={msg} />

            <div className="auth-actions">
              <button type="submit" className="btn-primary" disabled={ocupado}>
                {modo === "login" ? "Entrar" : "Criar conta"}
              </button>
            </div>
          </form>

          <p className="auth-switch">
            <span>{modo === "login" ? "Não tem conta?" : "Já tem conta?"}</span>{" "}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                const novo = modo === "login" ? "cadastro" : "login";
                trocouDeModo.current = true;
                // Imediato, e a animação que se vire: fazer o clique
                // esperar 200ms de transição é a diferença entre "o app
                // respondeu" e "o app travou".
                setModo(novo);
                setMsg(null);
                setAnuncio(
                  novo === "login" ? "Formulário de entrar." : "Formulário de criar conta."
                );
              }}
            >
              {modo === "login" ? "Criar conta" : "Entrar"}
            </button>
          </p>

          {modo === "login" && (
            <p className="auth-switch">
              <button type="button" className="link-btn suave destino" onClick={esqueci}>
                {email.trim()
                  ? `Enviar link de recuperação para ${email.trim()}`
                  : "Esqueci minha senha — preencha o email acima"}
              </button>
            </p>
          )}
        </div>
        {largo && <VitrineEntrada />}
      </div>
    </div>
  );
}
