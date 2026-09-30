import { useEffect, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as social from "../../services/socialService";
import Camada from "../../components/Camada";
import Avatar from "../../components/Avatar";
import NomeComSelo from "../../components/NomeComSelo";
import MenuAcoes from "../../components/MenuAcoes";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { insigniasGuardadas } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";
import { relacaoCom, podeVerPerfil, visibilidadeDe } from "../../lib/relacao";
import { nivelDosTotais } from "../../lib/nivel";
import { useEstatisticas } from "../../hooks/useEstatisticas";
import "./social.css";

// ---------- Mini-perfil (Etapa 9) ----------
// O cartão que abre ao tocar num avatar: quem é a pessoa, e o que dá
// para fazer com ela — sem sair da tela em que se estava.
//
// ---------- o problema que ele resolve ----------
// Tocar num avatar do feed LEVA para o perfil inteiro. Quem estava lendo
// a trilha perde a rolagem, e voltar não a devolve. O gesto mais comum
// do feed ("quem é essa pessoa?") custava uma viagem de ida e volta e o
// lugar em que se estava.
//
// ---------- por que uma `Camada`, e não um `Modal` ----------
// Porque a pergunta é "me diga rapidinho", e não "pare tudo". A `Camada`
// já é folha no celular e popover ANCORADO no PC — ancorado no próprio
// avatar que a abriu, para o olho não precisar viajar até o centro e
// voltar. E ela já promete as quatro coisas que este cartão precisa:
// foco preso, Escape, retorno do foco a quem abriu, e fundo que não
// rola. Nenhuma delas foi escrita de novo aqui.

/**
 * @param {object} props
 * @param {{ id: string, nome?: string }} props.pessoa
 * @param {HTMLElement|null} [props.ancora]  o avatar que abriu
 * @param {() => void} props.onFechar
 */
export default function MiniPerfil({ pessoa, ancora, onFechar }) {
  // ---------- a `Camada` quer um REF, e não o nó ----------
  // Ela lê `ancora.current.getBoundingClientRect()`. Passando o elemento
  // direto, `ancora.current` é `undefined`, a medida não acontece e o
  // popover do PC nasce SEM posição — no canto de cima da janela, longe
  // do avatar que o abriu. Foi o que a captura de 1440 mostrou.
  //
  // Quem abre o cartão tem um nó na mão (`e.currentTarget`), que é o
  // natural; o embrulho é feito aqui, uma vez, em vez de em cada uma das
  // quatro superfícies que o chamam.
  // `useRef(valor)` guarda na CRIAÇÃO, sem escrever durante o desenho —
  // escrever seria o `Cannot access refs during render`, e a regra está
  // certa: um ref escrito no desenho não avisa ninguém que mudou.
  //
  // Guardar só o primeiro valor basta, e não é preguiça: a `Camada` lê a
  // medida UMA vez, na montagem. Para o cartão de outra pessoa nascer no
  // lugar certo, quem precisa mudar é o componente inteiro — daí o
  // `key={miniPerfil.id}` no App.jsx.
  const ancoraRef = useRef(ancora || null);

  const {
    user,
    nomes,
    aparencias,
    amizades,
    seguindo,
    bloqueados,
    garantirAparenciaDe,
    abrirPerfilAmigo,
    abrirChat,
    abrirDenuncia,
    alternarSeguir,
    carregarSocial,
    mostrarToast,
  } = useCampos(
    "user",
    "nomes",
    "aparencias",
    "amizades",
    "seguindo",
    "bloqueados",
    "garantirAparenciaDe",
    "abrirPerfilAmigo",
    "abrirChat",
    "abrirDenuncia",
    "alternarSeguir",
    "carregarSocial",
    "mostrarToast"
  );

  // ---------- o que o cache JÁ tem, e o que falta ----------
  // O `nomes` do socialSlice guarda o recorte LEVE (nome, @nick, foto,
  // título, cor, moldura, insígnias, status) — é o que cabe ao lado de
  // um nome numa lista, e desenha quase todo este cartão sozinho.
  //
  // O que falta é o `banner_url`, que é de tela de perfil. A busca extra
  // é só por causa dele, acontece uma vez por pessoa e NÃO baixa a
  // estante — que é o que o perfil inteiro faria.
  //
  // E ela é o `garantirAparenciaDe` que o store já tinha, e não um cache
  // próprio: dois caches da mesma coisa divergem na primeira distração,
  // e o do store já é endereçado por id (uma resposta atrasada não tem
  // como pintar a pessoa errada).
  const info = (nomes && nomes[pessoa.id]) || {};
  const aparencia = (aparencias && aparencias[pessoa.id]) || null;

  useEffect(() => {
    if (pessoa.id) garantirAparenciaDe(pessoa.id);
  }, [pessoa.id, garantirAparenciaDe]);

  const { numeros } = useEstatisticas(pessoa.id);
  const [convidando, setConvidando] = useState(false);

  const nome = info.nome || pessoa.nome || "Leitor";
  const relacao = relacaoCom(user && user.id, pessoa.id, { amizades, seguindo });
  const bloqueado = bloqueados instanceof Set && bloqueados.has(pessoa.id);

  // ---------- a cor fica PRESA ao cartão ----------
  // `tem-acento` no próprio contêiner e nunca acima dele: o feed de quem
  // visita continua com a cor de quem visita, e só este retângulo veste
  // a da pessoa. É a mesma regra do cartão de post, e é o que impede a
  // cor alheia de escorrer para a tela inteira.
  const idDaCor = aparencia ? aparencia.cor : info.cor;
  const cor = estiloDeAcento(idDaCor);

  // Perfil fechado responde com o mínimo: nome, foto e o caminho para
  // pedir amizade. Mostrar título, insígnias e nível de quem fechou o
  // perfil seria a tela contornando a escolha da pessoa.
  const aberto = podeVerPerfil(relacao, visibilidadeDe(aparencia || info));

  const status = statusEmUso(
    aparencia && aparencia.statusExpiraEm !== undefined ? aparencia : info
  );
  const nivel = numeros && numeros.totais ? nivelDosTotais(numeros.totais) : null;
  const mostraNivel = aberto && nivel && (!aparencia || aparencia.mostrarNivel !== false);

  const irAoPerfil = () => {
    abrirPerfilAmigo(pessoa.id, nome);
    onFechar();
  };

  // Mesmo caminho do cartão de Amigos: o serviço faz a busca pelo @nick e
  // grava o convite. Aqui o @nick já está na mão, então não há campo a
  // preencher — é o atalho que o mini-perfil existe para dar.
  const convidar = async () => {
    setConvidando(true);
    try {
      await social.convidarPorNick(info.nick, user && user.id);
      mostrarToast(`Convite enviado para ${nome}.`);
      carregarSocial(true);
      onFechar();
    } catch (e) {
      mostrarToast(e.message);
      setConvidando(false);
    }
  };

  return (
    <Camada
      onFechar={onFechar}
      rotulo={`Perfil de ${nome}`}
      ancora={ancoraRef}
      className="mini-perfil"
    >
      {/* ---------- a cor vive num embrulho DENTRO da camada ----------
          E não na própria `Camada`: o `style` dela é da POSIÇÃO (é assim
          que o popover nasce colado no avatar no PC), e escrever as
          variáveis por cima apagaria o `top`/`left` calculado.

          `tem-acento` sem as variáveis inline não pinta nada — as duas
          metades andam juntas, e é por isso que elas estão no mesmo
          elemento aqui. */}
      <div className={`mini-corpo ${classeDeAcento(idDaCor)}`} style={cor || undefined}>
        {/* ---------- o "⋯" no CANTO, e não no fim da fileira ----------
            Ele estava junto dos botões, e a 360px a fileira enchia antes
            dele: sobrava um menu sozinho numa linha só dele, que lê como
            erro de layout. No canto ele não depende de quanto espaço
            sobrou, e é onde todo aplicativo o põe.

            Fora do `!euMesmo` de baixo pela mesma razão que os botões
            estão dentro: denunciar a si mesmo não é oferta a fazer. */}
        {!relacao.euMesmo && (
          <div className="mini-mais">
            <MenuAcoes rotulo={`Mais ações sobre ${nome}`}>
              {/* Denunciar antes de bloquear, e não depois: denunciar é o
                que resolve o problema para os outros também. Reusa o
                modal que já existe — esta etapa não escreveu fluxo de
                moderação nenhum. */}
              <button
                type="button"
                className="danger"
                onClick={() => {
                  abrirDenuncia({ tipo: "perfil", alvoId: pessoa.id, titulo: nome });
                  onFechar();
                }}
              >
                Denunciar perfil
              </button>
              {/* ---------- bloquear LEVA ao perfil, e não bloqueia aqui ----------
                É a única ação desta lista que não se desfaz num toque, e
                a confirmação dela mora no perfil inteiro. Bloquear de
                dentro de um popover, sem confirmar, é irreversível demais
                para um gesto que começou em "quem é essa pessoa?". */}
              <button type="button" className="danger" onClick={irAoPerfil}>
                {bloqueado ? "Desbloquear no perfil" : "Bloquear no perfil"}
              </button>
            </MenuAcoes>
          </div>
        )}
        {/* ---------- o banner, ou uma faixa na cor da pessoa ----------
          Nulo não pode virar um buraco branco no topo: a faixa em
          `--acento` é o mesmo lugar, com a mesma altura, pintada com a
          cor que a pessoa escolheu. Quem não escolheu cor recebe a do
          app, e o cartão continua com a mesma forma. */}
        <div
          className={`mini-banner ${aparencia && aparencia.banner ? "com-foto" : ""}`}
          style={
            aparencia && aparencia.banner
              ? { backgroundImage: `url(${aparencia.banner})` }
              : undefined
          }
          aria-hidden="true"
        />

        <div className="mini-topo">
          <Avatar
            classe="perfil-avatar-circle perfil-avatar-sm mini-avatar"
            url={info.avatarUrl}
            nome={nome}
            moldura={aparencia ? aparencia.moldura : info.moldura}
            corMoldura={aparencia ? aparencia.molduraCor : info.molduraCor}
            cor={aparencia ? aparencia.cor : info.cor}
          />
          <div className="mini-nome">
            <NomeComSelo
              className="empilhado"
              nome={nome}
              titulo={aberto ? (aparencia && aparencia.titulo) || info.titulo || null : null}
              insignias={
                aberto
                  ? insigniasGuardadas((aparencia && aparencia.insignias) || info.insignias)
                  : []
              }
              status={aberto ? status : null}
            />
            {info.nick && <span className="mini-nick mono">@{info.nick}</span>}
          </div>
        </div>

        {/* O nível em uma linha, e sem barra: a barra é do perfil, onde há
          espaço para ela dizer quanto falta. Aqui o número basta.

          ---------- e por que NÃO há "Lendo agora" ----------
          A especificação pedia. A `aparenciaDe` devolve `lendoAgora` como
          UUID da obra, e virar isso em nome exige a estante da pessoa —
          que é exatamente o que o item 4 da mesma especificação proíbe
          baixar aqui. Das duas promessas, a de não baixar a estante é a
          que protege alguém; a outra é conveniência. O nome continua no
          perfil inteiro, a um toque de distância no "Ver perfil". */}
        {mostraNivel && (
          <p className="mini-nivel mono">
            <span className="mini-nivel-rotulo">Nível</span> {nivel.nivel}
          </p>
        )}

        {/* ---------- as ações, e o que decide cada uma ----------
          Nenhuma sobre si: o feed mostra os seus posts também, e oferecer
          "adicionar amigo" a si mesmo seria ridículo. */}
        {!relacao.euMesmo && (
          <div className="mini-acoes">
            <button type="button" className="btn-fetch" onClick={irAoPerfil}>
              Ver perfil
            </button>

            {/* Mensagem só para quem já é amigo: conversa com estranho é o
              que o convite existe para intermediar. */}
            {relacao.amigo && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  abrirChat("dm", pessoa.id, nome);
                  onFechar();
                }}
              >
                Mensagem
              </button>
            )}

            {/* Convidar só quando não há relação nenhuma, e só com @nick na
              mão (é por ele que o serviço acha a pessoa). Pendente não
              oferece de novo: um segundo convite não faz nada e parece
              que fez. */}
            {!relacao.amigo && !relacao.pendente && info.nick && (
              <button type="button" className="btn-ghost" onClick={convidar} disabled={convidando}>
                {convidando ? "Enviando…" : "Adicionar"}
              </button>
            )}
            {relacao.pendente && <span className="label-hint mini-pendente">Convite enviado</span>}

            {/* Seguir e ser amigo CONVIVEM: são níveis, não alternativas —
              mesma regra do PerfilAmigo, e ela mora em lib/relacao.js.
              Some enquanto `seguindo` é nulo ("ainda não sei quem eu
              sigo"), senão o rótulo piscaria de "Seguir" para "Seguindo". */}
            {seguindo !== null && (
              <button
                type="button"
                className={`btn-ghost ${relacao.euSigo ? "seguindo" : ""}`}
                aria-pressed={relacao.euSigo}
                onClick={() => alternarSeguir(pessoa.id)}
              >
                {relacao.euSigo ? "Seguindo" : "Seguir"}
              </button>
            )}
          </div>
        )}
      </div>
    </Camada>
  );
}
