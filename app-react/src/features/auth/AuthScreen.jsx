import { useEffect, useRef, useState } from "react";
import * as authService from "../../services/authService";
import { nickDisponivel } from "../../services/perfilService";
import { limparNick } from "../../lib/helpers";
import { mensagemDeAuth, ehEmailNaoConfirmado, erroDoLink } from "../../lib/erroAuth";
import { problemaNaSenha, DICA_SENHA, MINIMO_SENHA } from "../../lib/senha";
import { problemaNoPerfil } from "../../lib/perfilCadastro";
// As MESMAS frases da apresentação, e não cópias delas: as duas telas
// dizem a promessa do app, e duas cópias de um texto são duas cópias que
// vão divergir. É o motivo de o `Marca.jsx` existir, escrito no topo
// dele — lá eram cinco cópias do nome. O `SUBTITULO` saiu daqui de
// propósito — ver o comentário dele em lib/apresentacao.js.
import { BORDAO, TAGLINE } from "../../lib/apresentacao";
import { IconOlho } from "../../components/Icons";
import VitrineEntrada from "./VitrineEntrada";
import { useTelaLarga } from "../../hooks/useTelaLarga";
import Marca from "../../components/Marca";
import MensagemDaEntrada, { ID_DO_ERRO } from "./MensagemDaEntrada.jsx";
import { erroDeEntrada, okDeEntrada, trabalhandoNaEntrada } from "./mensagemDaEntrada";
import { camposDoErro, marcado } from "./campoDoErro";
import { avisoDoCampo, campoDaEntrada, idDoAviso } from "./validacaoDoCampo";
import RodapePublico from "./RodapePublico";
import { USO_ATUAL } from "../../lib/informacoesPublicas";

// ---------- Tela de entrada (login / criar conta / recuperar) ----------
// `modoInicial` chega da PortaDeEntrada: quem clicou em "Criar conta" na
// apresentação já cai no formulário de cadastro. O padrão continua sendo
// "login", que é o caso de quem abre o app direto.
//
// `aoVoltar` só existe para quem veio da apresentação (ver
// PortaDeEntrada.jsx); sem ele não há botão de voltar.
//
// ---------- a ordem do cartão ----------
// Abas (Entrar / Criar conta) no topo, título do modo, campos, o
// "Esqueci minha senha" logo abaixo da senha, a mensagem e o botão. A
// primeira versão tinha a troca de modo e o "esqueci" DEPOIS do botão:
// quem procurava "criar conta" tinha de rolar até o rodapé do cartão, e
// quem esqueceu a senha procurava embaixo do campo dela — e não achava.
export default function AuthScreen({ modoInicial = "login", aoVoltar, aoAjuda }) {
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
  // `livre` vale true, false ou null — e o null é o terceiro caso, não a
  // ausência dele: "perguntei sobre ESTE @nick e não obtive resposta".
  // Ver o `catch` do efeito, e o `estadoNick` logo abaixo.
  const [veredito, setVeredito] = useState(null); // { nick, livre } | null
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  // ---------- o link do e-mail que voltou com erro ----------
  // Link de confirmação vencido ou já usado devolve a pessoa para cá com
  // o erro no endereço (ver `erroDoLink`). Sem isto ela caía na tela de
  // entrada sem saber que o clique no e-mail não tinha dado certo. Lido
  // uma vez, na montagem, e o endereço é limpo em seguida: recarregar a
  // página não pode repetir um aviso que já foi dado.
  const [msg, setMsg] = useState(() => {
    const frase = erroDoLink(window.location.hash, window.location.search);
    return frase ? erroDeEntrada(frase) : null;
  });
  useEffect(() => {
    if (!erroDoLink(window.location.hash, window.location.search)) return;
    // Só os parâmetros do erro saem: um `?share=` (ou qualquer outro) que
    // estivesse junto continua no endereço.
    const url = new URL(window.location.href);
    for (const k of ["error", "error_code", "error_description"]) url.searchParams.delete(k);
    if (erroDoLink(url.hash, "")) url.hash = "";
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);
  const [ocupado, setOcupado] = useState(false);
  const [errosNativos, setErrosNativos] = useState({});
  // ---------- a conta existe e ainda não foi confirmada ----------
  // Com "Confirm email" ligado no painel, é o estado entre o cadastro e o
  // clique no link. Ligado quando o cadastro termina sem sessão, ou quando
  // o login responde `email_not_confirmed`; é ele que mostra o
  // "Reenviar link de confirmação". Trocar de modo desliga.
  const [naoConfirmado, setNaoConfirmado] = useState(false);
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
  //
  // ---------- e "não sei" não é "ocupado" nem "conferindo" ----------
  // Quando a pergunta falha (rede fora, ou a função do banco ainda
  // fechada ao visitante), o veredito volta com `livre: null`. Ele PRECISA
  // ser lido antes do par livre/ocupado, senão `null` é falsy e vira
  // "ocupado" — acusar de tomado um @nick que talvez esteja livre é
  // justamente o que o `catch` existe para não fazer.
  //
  // E precisa ser um veredito, e não a falta de um: com `setVeredito(null)`
  // o estado voltava a ser "olhando", e o aviso ficava dizendo
  // "Conferindo…" para sempre — uma tela que promete um trabalho que
  // parou. Silêncio é não acusar nada; não é fingir que ainda se está
  // trabalhando.
  const respondido = veredito?.nick === nick;
  const estadoNick =
    modo !== "cadastro" || !nick
      ? null
      : nick.length < 3
        ? "curto"
        : !respondido
          ? "olhando"
          : veredito.livre === null
            ? null
            : veredito.livre
              ? "livre"
              : "ocupado";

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

  // Erro de um campo fica junto dele. Credenciais incorretas continuam
  // juntas: o servidor não informa se foi o email ou a senha.
  const erroNoCampo = msg?.tipo === "err" && msg.campos?.length === 1;
  const textoDoCampo = (alvo) =>
    errosNativos[alvo] || (erroNoCampo && marcado(msg, alvo) ? msg.texto : null);
  const invalido = (alvo) => !!errosNativos[alvo] || marcado(msg, alvo) || undefined;
  const descritoPor = (alvo, base) =>
    [
      ...new Set([
        base,
        textoDoCampo(alvo) ? idDoAviso(alvo) : marcado(msg, alvo) ? ID_DO_ERRO : null,
      ]),
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  // Só o aviso ligado ao valor editado perde a validade. Uma falha de
  // conexão, limite de tentativas ou confirmação não é corrigida digitando.
  const aoEditarCampo = (e) => {
    const alvo = campoDaEntrada(e.target.id);
    if (!alvo) return;
    if (errosNativos[alvo]) {
      const texto = avisoDoCampo(e.target);
      const proximos = { ...errosNativos, [alvo]: texto };
      setErrosNativos(proximos);
      if (!Object.values(proximos).some(Boolean) && msg?.validacaoNativa) setMsg(null);
    }
    if (marcado(msg, alvo)) setMsg(null);
  };
  const aoCampoInvalido = (e) => {
    const alvo = campoDaEntrada(e.target.id);
    if (!alvo) return;
    const texto = avisoDoCampo(e.target);
    setErrosNativos((atuais) => ({ ...atuais, [alvo]: texto }));
    setMsg({
      ...erroDeEntrada("Revise os campos indicados para continuar."),
      validacaoNativa: true,
    });
  };

  useEffect(() => {
    if (msg?.tipo !== "err" || !msg.campos?.length) return;
    const primeiro = {
      email: "auth-email",
      senha: "auth-pass",
      nome: "auth-name",
      nick: "auth-nick",
    }[msg.campos[0]];
    document.getElementById(primeiro)?.focus();
  }, [msg]);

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
        // nick-no-cadastro.sql não rodou): o aviso some em vez de acusar
        // "ocupado" um @nick que talvez esteja livre. O cadastro segue, e
        // a reivindicação na primeira sessão confere de novo.
        //
        // `livre: null` e não `setVeredito(null)`: o segundo apagava a
        // pergunta junto com a resposta, o estado voltava a "olhando", e
        // o aviso prometia "Conferindo…" para sempre. Com o @nick junto,
        // isto quer dizer "perguntei sobre este, e não sei" — que é
        // exatamente o que aconteceu.
        setVeredito({ nick, livre: null });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [nick, modo]);

  const enviar = async (e) => {
    e.preventDefault();
    if (ocupado) return;
    setErrosNativos({});

    // A conferida acontece ANTES da rede, e só no cadastro: no login a
    // senha já existe, e recusar aqui trancaria quem criou a conta
    // quando a regra do servidor era outra.
    if (modo === "cadastro") {
      const problema = problemaNaSenha(senha);
      if (problema) {
        setMsg(erroDeEntrada(problema, ["senha"]));
        return;
      }
      const problemaPerfil = problemaNoPerfil(nome, nick);
      if (problemaPerfil) {
        setMsg(erroDeEntrada(problemaPerfil.texto, [problemaPerfil.campo]));
        document
          .getElementById(problemaPerfil.campo === "nome" ? "auth-name" : "auth-nick")
          ?.focus();
        return;
      }
      if (estadoNick === "ocupado") {
        document.getElementById("auth-nick")?.focus();
        // O aviso fica junto do @nick; a mensagem geral só pede revisão.
        setMsg(erroDeEntrada("Escolha outro @nick para continuar.", ["nick"]));
        return;
      }
    }

    setOcupado(true);
    setNaoConfirmado(false);
    setMsg(trabalhandoNaEntrada(modo === "login" ? "Entrando…" : "Criando sua conta…"));
    try {
      if (modo === "login") {
        await authService.login(email, senha);
      } else {
        const dados = await authService.cadastrar(email, senha, nome.trim(), nick);
        // Daqui a pessoa sai do app: o próximo passo é a caixa de
        // entrada dela. O `.auth-msg.ok` desenha isso como bloco, e não
        // como mais uma linha de 13px igual a "Entrando…" — ver o
        // mensagemDaEntrada.js.
        //
        // ---------- com sessão ou sem sessão ----------
        // Com "Confirm email" ligado, o cadastro volta SEM sessão: a conta
        // só entra depois do clique no link. A frase antiga ("confira seu
        // email se for pedido") deixava a pessoa sem saber se era para
        // esperar ou para ir à caixa de entrada. Com sessão, o app troca
        // de tela sozinho e a frase nem chega a ser lida.
        if (dados && dados.session) {
          setMsg(okDeEntrada("Conta criada!"));
        } else {
          setMsg(
            okDeEntrada(
              `Conta criada! Enviamos um link de confirmação para ${email.trim()}. Abra-o para entrar.`
            )
          );
          setNaoConfirmado(true);
        }
      }
    } catch (err) {
      // Conta criada e ainda não confirmada: a frase diz o que fazer, e o
      // botão de reenvio aparece embaixo do "Entrar".
      if (ehEmailNaoConfirmado(err)) setNaoConfirmado(true);
      // A frase continua vindo inteira da porta única de tradução; o que
      // se acrescenta é ONDE olhar, lido da própria frase — ver o
      // campoDoErro.js, que explica por que a chave é ela e não o erro
      // cru. Sem rede o `mensagemDeAuth` já responde "Sem conexão com o
      // servidor": o envio fala, ao contrário da conferência do @nick,
      // que se cala de propósito.
      const frase = mensagemDeAuth(err);
      setMsg(erroDeEntrada(frase, camposDoErro(frase)));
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
  // ---------- trocar de modo ----------
  // Uma função só, chamada pelas duas abas. Faz EXATAMENTE o que o "Não
  // tem conta? Criar conta" do rodapé fazia: marca que houve troca (é o
  // que libera o foco para o primeiro campo — ver `trocouDeModo`), muda o
  // modo na hora, apaga a mensagem e anuncia a tela nova.
  //
  // Tocar na aba que já está escolhida não é troca: não apaga mensagem,
  // não anuncia nada e não mexe no foco.
  const trocarModo = (novo) => {
    if (novo === modo) return;
    trocouDeModo.current = true;
    // Imediato, e a animação que se vire: fazer o clique esperar 200ms
    // de transição é a diferença entre "o app respondeu" e "o app
    // travou".
    setModo(novo);
    setMsg(null);
    setErrosNativos({});
    setNaoConfirmado(false);
    setAnuncio(novo === "login" ? "Formulário de entrar." : "Formulário de criar conta.");
  };

  // ---------- as abas são botões com `role="tab"`, e não o `Segmentado` ----------
  // O `Segmentado` serve para escolha que só troca o conteúdo da mesma
  // região, e ele ATIVA ao mover a seta — o que aqui brigaria com a regra
  // desta tela de levar o foco ao primeiro campo do modo novo: a primeira
  // seta trocaria o modo, o foco iria para o campo, e a segunda seta
  // digitaria no campo. Estas duas abas são alcançadas pelo Tab uma a
  // uma e ativam no Enter/Espaço, como o botão de troca antigo; as setas
  // só andam entre elas, sem ativar. O desenho é o das abas do Perfil.
  //
  // O ouvinte fica em cada aba, e não na `tablist`: uma `div` com
  // ouvinte de teclado precisaria ser focável para o leitor de tela, e
  // ela não é uma parada — as abas são.
  const noTecladoDaAba = (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const abas = [...e.currentTarget.parentElement.querySelectorAll('[role="tab"]')];
    const atual = abas.indexOf(e.currentTarget);
    abas[(atual + (e.key === "ArrowRight" ? 1 : abas.length - 1)) % abas.length]?.focus();
  };

  const esqueci = async () => {
    // ---------- e ele disparava duas vezes ----------
    // O envio tem `disabled={ocupado}` desde sempre; este caminho não
    // tinha guarda nenhuma. Dois cliques seguidos no "Enviar link"
    // mandavam DOIS emails — e o segundo costuma esbarrar no limite de
    // tentativas do servidor, então a pessoa que clicou com pressa
    // recebia "Muitas tentativas seguidas" por ter clicado com pressa.
    if (ocupado) return;
    setErrosNativos({});
    if (!email.trim()) {
      setMsg(erroDeEntrada("Preencha o email acima para receber o link.", ["email"]));
      document.getElementById("auth-email")?.focus();
      return;
    }
    setOcupado(true);
    setMsg(trabalhandoNaEntrada("Enviando o link…"));
    try {
      await authService.recuperarSenha(email);
      // O endereço confirmado na resposta: é a única forma de a pessoa
      // saber que o link foi para a caixa certa, e não para um email
      // digitado errado.
      //
      // Fim do caminho pelo mesmo motivo do cadastro: o link está na
      // caixa de entrada, e o próximo passo acontece fora do app.
      setMsg(okDeEntrada(`Enviamos um link de recuperação para ${email.trim()}.`));
    } catch (err) {
      const frase = mensagemDeAuth(err, "Não foi possível enviar o link.");
      setMsg(erroDeEntrada(frase, camposDoErro(frase)));
    } finally {
      setOcupado(false);
    }
  };

  // ---------- reenviar o link de confirmação ----------
  // Mesmo desenho do `esqueci` logo acima: guarda contra clique duplo,
  // pede o e-mail se o campo estiver vazio, e diz para onde foi.
  const reenviar = async () => {
    if (ocupado) return;
    setErrosNativos({});
    if (!email.trim()) {
      setMsg(erroDeEntrada("Preencha o email acima para receber o link.", ["email"]));
      document.getElementById("auth-email")?.focus();
      return;
    }
    setOcupado(true);
    setMsg(trabalhandoNaEntrada("Reenviando o link…"));
    try {
      await authService.reenviarConfirmacao(email.trim());
      setMsg(okDeEntrada(`Enviamos um novo link de confirmação para ${email.trim()}.`));
    } catch (err) {
      const frase = mensagemDeAuth(err, "Não foi possível reenviar o link.");
      setMsg(erroDeEntrada(frase, camposDoErro(frase)));
    } finally {
      setOcupado(false);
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
        {/* O bordão em cima e a tagline embaixo, como na recepção e na
            vitrine. No celular estreito (<560px) NADA disto aparece, e
            é decisão: quem vê o cartão ali já conhece o app — veio da
            recepção ou já entrou neste aparelho — e só quer entrar; uma
            manchete acima do formulário empurraria o campo de e-mail
            para baixo da dobra. Deitado (844x390) idem, pela altura. */}
        <div className="auth-promessa">
          <p className="auth-promessa-bordao display">{BORDAO}</p>
          <p className="auth-promessa-tagline">{TAGLINE}</p>
        </div>
        {/* ---------- a coluna: a fileira de cima e o cartão ----------
            A mesma anatomia do Perfil: uma fileira com a volta e as abas
            ("← Estante" + Perfil / Configurações lá; "← Voltar" + Entrar /
            Criar conta aqui), e embaixo o cartão do que a aba escolheu.
            As abas ficavam DENTRO do cartão, e repetiam o título dele a
            30px de distância — "ENTRAR" na pílula e "ENTRAR" em letras de
            impacto logo abaixo. Fora do cartão, a aba É o título visível,
            como no Perfil; o `h2` continua no cartão para quem navega
            por títulos, fora da tela.

            A volta é a mesma pílula do "← Estante", e só existe para quem
            veio da recepção (`aoVoltar` chega da PortaDeEntrada). */}
        <div className="auth-coluna">
          <div className="auth-topo">
            {aoVoltar && (
              <button type="button" className="auth-voltar" onClick={aoVoltar}>
                ← Voltar
              </button>
            )}
            <div className="auth-abas" role="tablist" aria-label="Entrar ou criar conta">
              {[
                ["login", "Entrar"],
                ["cadastro", "Criar conta"],
              ].map(([id, rotulo]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`auth-aba-${id}`}
                  className={`auth-aba ${modo === id ? "ativa" : ""}`}
                  aria-selected={modo === id}
                  aria-controls="auth-painel"
                  onClick={() => trocarModo(id)}
                  onKeyDown={noTecladoDaAba}
                >
                  {rotulo}
                </button>
              ))}
            </div>
          </div>
          <div className="auth-card">
            <div id="auth-painel" role="tabpanel" aria-labelledby={`auth-aba-${modo}`}>
              {/* Fora da tela, e não apagado: a aba escolhida já é o título
                para quem vê, e um segundo "ENTRAR" em letras de impacto
                era a mesma palavra duas vezes. Quem navega por títulos
                continua encontrando o `h2` embaixo da marca. */}
              <h2 className="sr-only">{modo === "login" ? "Entrar" : "Criar conta"}</h2>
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

              {/* `aria-busy` enquanto o pedido corre: o botão desabilitado
              e o "Entrando…" da região polida dizem para quem OLHA e
              para quem OUVE; isto diz para a tecnologia assistiva que o
              formulário inteiro está no meio de uma operação, e que o
              que ela lê agora pode mudar. */}
              <form
                onSubmit={enviar}
                onInvalid={aoCampoInvalido}
                onChange={aoEditarCampo}
                aria-busy={ocupado}
              >
                <div className="field">
                  <label htmlFor="auth-email">Email</label>
                  <input
                    id="auth-email"
                    ref={primeiroCampo}
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="voce@email.com"
                    aria-invalid={invalido("email")}
                    aria-describedby={descritoPor("email")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {textoDoCampo("email") && (
                    <p className="auth-aviso err" id="auth-email-aviso">
                      {textoDoCampo("email")}
                    </p>
                  )}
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
                      aria-invalid={invalido("senha")}
                      aria-describedby={descritoPor(
                        "senha",
                        modo === "cadastro" ? "auth-pass-aviso" : null
                      )}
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
                  tela. No login só aparece se a senha tiver sido recusada
                  ou se faltar preencher o campo. */}
                  {(modo === "cadastro" || textoDoCampo("senha")) && (
                    <p
                      className={`auth-aviso ${textoDoCampo("senha") || problemaDaSenha ? "err" : ""}`}
                      id="auth-pass-aviso"
                      aria-live="polite"
                    >
                      {textoDoCampo("senha") || problemaDaSenha}
                    </p>
                  )}
                  {/* ---------- "esqueci" mora embaixo da senha ----------
                  Era o último item do cartão, depois do botão e da troca
                  de modo — e é embaixo do campo de senha que as pessoas
                  procuram. Só no login: no cadastro não há senha a
                  esquecer. O comportamento é o mesmo de antes (ver
                  `esqueci`): com e-mail, o rótulo diz para onde vai o
                  link; sem e-mail, pede para preencher. Alinhado à
                  direita, e o e-mail longo quebra (`.destino`). */}
                  {modo === "login" && (
                    <p className="auth-esqueci">
                      <button
                        type="button"
                        className="link-btn suave destino"
                        onClick={esqueci}
                        disabled={ocupado}
                      >
                        {email.trim()
                          ? `Enviar link de recuperação para ${email.trim()}`
                          : "Esqueci minha senha — preencha o email acima"}
                      </button>
                    </p>
                  )}
                </div>

                {modo === "cadastro" && (
                  <>
                    <div className="field campo-novo">
                      <label htmlFor="auth-name">Nome de usuário</label>
                      <input
                        id="auth-name"
                        required
                        aria-invalid={invalido("nome")}
                        aria-describedby={descritoPor("nome")}
                        autoComplete="nickname"
                        maxLength={30}
                        placeholder="Como quer ser chamado?"
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                      />
                      {textoDoCampo("nome") && (
                        <p className="auth-aviso err" id="auth-name-aviso">
                          {textoDoCampo("nome")}
                        </p>
                      )}
                    </div>

                    <div className="field campo-novo">
                      <label htmlFor="auth-nick">
                        Seu @nick <span className="label-hint">é assim que amigos te acham</span>
                      </label>
                      <div className="name-row">
                        <span className="nick-prefix">@</span>
                        <input
                          id="auth-nick"
                          required
                          minLength={3}
                          pattern="[a-z0-9_]{3,20}"
                          value={nick}
                          /* o mesmo saneador das Configurações: minúsculas,
                       sem acento, só letra/número/underscore, 20 no
                       máximo. Escolher aqui e escolher lá tem de dar no
                       mesmo @nick. */
                          onChange={(e) => setNick(limparNick(e.target.value))}
                          maxLength={20}
                          autoCapitalize="none"
                          autoComplete="off"
                          placeholder="leitor"
                          aria-invalid={invalido("nick")}
                          aria-describedby={descritoPor("nick", "auth-nick-aviso")}
                        />
                      </div>
                      {/* Sempre no DOM, mesmo vazio: um aviso que aparece e
                    some empurra o formulário inteiro para baixo a cada
                    tecla, e o `aria-live` só é anunciado se o elemento
                    já existia quando o texto mudou. */}
                      <p
                        className={`auth-aviso ${
                          textoDoCampo("nick") || estadoNick === "ocupado"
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
                        {textoDoCampo("nick") ||
                          (estadoNick === "curto"
                            ? "Precisa de ao menos 3 caracteres."
                            : estadoNick === "olhando"
                              ? "Conferindo…"
                              : estadoNick === "livre"
                                ? `@${nick} está livre.`
                                : estadoNick === "ocupado"
                                  ? `@${nick} já está em uso — escolha outro.`
                                  : null)}
                      </p>
                    </div>
                  </>
                )}

                <MensagemDaEntrada mensagem={msg} erroNoCampo={erroNoCampo} />

                {modo === "cadastro" && <p className="auth-gratuidade">{USO_ATUAL}</p>}

                <div className="auth-actions">
                  <button type="submit" className="btn-primary" disabled={ocupado}>
                    {modo === "login" ? "Entrar" : "Criar conta"}
                  </button>
                </div>
                {modo === "cadastro" && aoAjuda && (
                  <p className="auth-dados">
                    Nome e @nick identificam seu perfil.{" "}
                    <button type="button" className="link-btn" onClick={(e) => aoAjuda(e, "dados")}>
                      Entenda o uso dos seus dados
                    </button>
                  </p>
                )}
                {/* ---------- só existe enquanto a conta espera o clique ----------
                Embaixo do botão, e não acima: aparecer acima empurraria o
                "Entrar" para baixo do dedo de quem acabou de tocá-lo. Mesma
                forma e mesma classe do "Esqueci minha senha" — é o mesmo
                tipo de gesto (um link por e-mail), e nada novo entra no CSS. */}
                {naoConfirmado && (
                  <p className="auth-esqueci">
                    <button
                      type="button"
                      className="link-btn suave destino"
                      onClick={reenviar}
                      disabled={ocupado}
                    >
                      {email.trim()
                        ? `Reenviar link de confirmação para ${email.trim()}`
                        : "Reenviar link de confirmação — preencha o email acima"}
                    </button>
                  </p>
                )}
              </form>
            </div>
          </div>
          <RodapePublico aoAjuda={aoAjuda} />
        </div>
        {largo && <VitrineEntrada />}
      </div>
    </div>
  );
}
