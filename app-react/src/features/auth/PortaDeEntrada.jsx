import { lazy, Suspense, useEffect, useRef, useState, useTransition } from "react";
import AuthScreen from "./AuthScreen";
import Apresentacao from "./Apresentacao";
import AjudaPublica from "./AjudaPublica";
import { jaEntrouNesteAparelho } from "../../lib/apresentacao";
import { erroDoLink } from "../../lib/erroAuth";
import { adiar } from "../../lib/adiado";
import { nickDoCaminho } from "../../lib/perfilPorEndereco";

const Demonstracao = lazy(() => adiar(() => import("./Demonstracao")));

// ---------- Apresentação ou formulário, dependendo de quem chegou ----------
// Visitante que nunca entrou neste aparelho vê a apresentação — é a
// única chance que o site tem de dizer o que o Estanty faz antes de
// pedir email e senha. Quem já entrou (o flag mora em
// lib/armazenamento.js, gravado por useAuth.js no primeiro login válido)
// vai direto ao formulário: já sabe o que é o app, e reapresentar a cada
// visita seria o clique extra que ninguém pediu.
//
// A decisão acontece uma vez, na montagem — useState(fn) chama a função
// só na primeira renderização, não a cada toque. Trocar para o
// formulário depois (pelo botão "Entrar" da apresentação) é local: não
// precisa reler o armazenamento de novo.
//
// ---------- e a volta ----------
// Quem veio da apresentação e abriu o formulário não tinha como voltar:
// o "← Voltar" existe só nesse caso. Quem já entrou neste aparelho
// nunca viu a apresentação, e um "Voltar" para uma tela que não existiu
// seria uma porta para lugar nenhum — por isso a prop `aoVoltar` só é
// passada quando a montagem começou pela apresentação.
//
// ---------- quem chegou pelo perfil de alguém ----------
// `portaInicial` e `aoVoltar` vêm do perfil aberto sem conta
// (estanty.com.br/<nick>, PerfilPublico.jsx): quem tocou "Criar minha
// conta" cai direto no cadastro, e o "← Voltar" devolve ao perfil — que
// é de onde a pessoa veio, e não a apresentação, que ela nunca viu.
export default function PortaDeEntrada({ portaInicial = null, aoVoltar = null } = {}) {
  // A resposta do armazenamento é lida UMA vez e guardada: é ela que diz
  // se houve apresentação nesta visita, e essa pergunta não muda depois
  // que a pessoa avança — só a porta muda.
  const [inicio] = useState(() => (jaEntrouNesteAparelho() ? "login" : null));
  // guarda o MODO pedido, e não só "quer entrar": quem clicou em "Criar
  // conta" na apresentação precisa cair no formulário já em cadastro —
  // mandá-lo para "Entrar" faria a pessoa procurar de novo o caminho que
  // ela acabou de escolher.
  //
  // ---------- quem chegou por um link de e-mail que falhou ----------
  // O link de confirmação é aberto, muitas vezes, num aparelho em que a
  // pessoa nunca entrou. Se ele vence, o Supabase devolve o erro no
  // endereço — e a apresentação escondia o aviso atrás de um clique. Ela
  // acabou de criar a conta: vai direto ao formulário, que mostra o
  // motivo (ver `erroDoLink` no AuthScreen). O "← Voltar" continua,
  // porque a apresentação existe nesta visita.
  const [porta, setPorta] = useState(
    () =>
      portaInicial ||
      inicio ||
      (erroDoLink(window.location.hash, window.location.search) ? "login" : null)
  );
  // ---------- quem chegou por estanty.com.br/<nick> ----------
  // A porta diz de quem é o perfil que o link pediu, e o caminho fica na
  // barra: depois de entrar, o perfil abre sozinho, dentro do app (ver
  // hooks/usePerfilPorEndereco.js). Sem conta, o perfil aberto a todos
  // já aparece antes desta porta (PerfilPublico.jsx); ela só chega aqui
  // direto quando o banco ainda não tem a função daquela tela.
  const [nickNoEndereco] = useState(() => nickDoCaminho(window.location.pathname));
  const [carregandoDemo, iniciarDemo] = useTransition();
  const botaoDemo = useRef(null);
  const devolverFocoDemo = useRef(false);
  const voltarDaDemo = () => {
    devolverFocoDemo.current = true;
    setPorta(null);
  };
  useEffect(() => {
    if (porta !== null || !devolverFocoDemo.current) return;
    devolverFocoDemo.current = false;
    botaoDemo.current?.focus();
  }, [porta]);
  const [ajuda, setAjuda] = useState(null);
  const retornoAjuda = useRef(null);
  const abrirAjuda = (evento, secao = "ajuda") => {
    // Consultar a ajuda cancela a abertura pendente: a demo não deve
    // substituir o fundo e remover o abridor enquanto a ajuda está aberta.
    if (carregandoDemo) setPorta(null);
    // Capture o botão antes de inert tirar o foco do fundo.
    retornoAjuda.current = evento?.currentTarget || document.activeElement;
    setAjuda(secao);
  };
  useEffect(() => {
    if (ajuda || !retornoAjuda.current) return;
    const alvo = retornoAjuda.current;
    retornoAjuda.current = null;
    if (alvo.isConnected) alvo.focus({ preventScroll: true });
  }, [ajuda]);
  return (
    <>
      {/* A ajuda abre por cima: os campos e a demonstração permanecem
          montados, preservando o que a pessoa estava preenchendo. */}
      <div inert={ajuda ? "" : undefined} aria-hidden={ajuda ? true : undefined}>
        {nickNoEndereco && porta !== "demo" && (
          <p className="porta-aviso-perfil">
            Entre ou crie sua conta para ver o perfil de <strong>@{nickNoEndereco}</strong>.
          </p>
        )}
        {/* A transição mantém a apresentação disponível até a demo chegar.
            Cancelar, abrir a ajuda ou escolher o cadastro interrompe a espera. */}
        <Suspense fallback={null}>
          {porta === "demo" ? (
            <Demonstracao
              aoVoltar={voltarDaDemo}
              aoCriarConta={() => setPorta("cadastro")}
              aoAjuda={abrirAjuda}
            />
          ) : porta ? (
            <AuthScreen
              modoInicial={porta}
              aoVoltar={aoVoltar || (inicio ? undefined : () => setPorta(null))}
              aoAjuda={abrirAjuda}
            />
          ) : (
            <Apresentacao
              aoEntrar={setPorta}
              aoExperimentar={() => iniciarDemo(() => setPorta("demo"))}
              carregandoDemo={carregandoDemo}
              aoCancelarDemo={() => setPorta(null)}
              referenciaDemo={botaoDemo}
              aoAjuda={abrirAjuda}
            />
          )}
        </Suspense>
      </div>
      {ajuda && <AjudaPublica secaoInicial={ajuda} aoFechar={() => setAjuda(null)} />}
    </>
  );
}
