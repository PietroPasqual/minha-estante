import { Fragment, useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as social from "../../services/socialService";
import * as colecaoService from "../../services/colecaoService";
import { estaArquivada } from "../../lib/arquivo";
import { relacaoCom, acaoDeSeguir, podeVerEstante } from "../../lib/relacao";
import StatsCard from "../perfil/StatsCard";
import DestaquesCard from "../perfil/DestaquesCard";
import LendoAgoraCard from "../perfil/LendoAgoraCard";
import ObraDaVezCard from "../perfil/ObraDaVezCard";
import MaratonaCard from "../perfil/MaratonaCard";
import ListaDestaqueCard from "../perfil/ListaDestaqueCard";
import DepoimentosCard from "../perfil/DepoimentosCard";
import AfinidadeCard from "./AfinidadeCard";
import { podeEscrever } from "../../lib/depoimentos";
import { agruparStats } from "../perfil/statsPerfil";
import Capa from "../../components/Capa";
import MenuAcoes from "../../components/MenuAcoes";
import NomeComSelo from "../../components/NomeComSelo";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import "../perfil/perfil.css";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";
import Avatar from "../../components/Avatar";
import { insigniasGuardadas } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";
import { modulosVisiveis } from "../perfil/modulos";
import { useAlvenaria } from "../perfil/alvenaria";
import NivelBarra from "../perfil/NivelBarra";
import { useEstatisticas } from "../../hooks/useEstatisticas";
import { enderecoDoPerfil } from "../../lib/perfilPorEndereco";
import { compartilhar } from "../../lib/navegador";

const TIPOS_ANIME = ["anime", "serie", "dorama", "filme"];
const TIPOS_MANGA = ["manga", "livro"];

// ---------- Perfil de um amigo (somente leitura) ----------
// Mesmos cartões de estatística/favoritos do seu próprio Perfil, mas
// sem nada editável e sem a sequência (leituras são privadas).
export default function PerfilAmigo() {
  const {
    amigoPerfilAberto,
    fecharPerfilAmigo,
    nomes,
    mostrarToast,
    abrirEstanteAmigo,
    amizades,
    responderAmizade,
    seguindo,
    alternarSeguir,
    user,
    abrirDenuncia,
    abrirBloqueio,
    bloqueados,
    desbloquearPessoa,
    garantirPerfilDe,
    aparencias,
    garantirAparenciaDe,
  } = useCampos(
    "amigoPerfilAberto",
    "fecharPerfilAmigo",
    "nomes",
    "mostrarToast",
    "abrirEstanteAmigo",
    "amizades",
    "responderAmizade",
    "seguindo",
    "alternarSeguir",
    "user",
    "abrirDenuncia",
    "abrirBloqueio",
    "bloqueados",
    "desbloquearPessoa",
    "garantirPerfilDe",
    "aparencias",
    "garantirAparenciaDe"
  );
  // `bloqueados` é `null` até a carga do social terminar. Nesse
  // intervalo o menu diz "Bloquear", que é o certo: mostrar
  // "Desbloquear" para quem talvez não esteja bloqueado seria pior que
  // mostrar a ação que, se repetida, o banco trata como inofensiva.
  const jaBloqueado = bloqueados instanceof Set && bloqueados.has(amigoPerfilAberto?.id);
  const [obras, setObras] = useState(null);
  // "não deu para carregar" e "ainda carregando" eram o MESMO estado
  // (`obras === null`), e o perfil ficava dizendo "Carregando…" para
  // sempre quando a consulta falhava. São duas coisas diferentes e
  // agora têm dois nomes.
  const [erro, setErro] = useState(false);
  // ---------- as listas, carimbadas com o dono ----------
  // O estado guarda DE QUEM ele é. Sem isso, trocar de perfil exigiria
  // um `setListas(null)` no corpo do efeito — e limpar assim é o que o
  // React chama de renderização em cascata (o lint reclama, e com
  // razão: a tela desenha uma vez com o dado errado antes de limpar).
  //
  // `null` é "ainda não sei"; `[]` é "nenhuma", e nesse caso o cartão
  // inteiro some — um cartão vazio explicando que está vazio é ruído em
  // cima de quem não publicou lista nenhuma.
  const [listas, setListas] = useState(null);
  const [aberta, setAberta] = useState(null);
  const [obrasDaLista, setObrasDaLista] = useState(null);
  // desfazer amizade em dois toques: o botão vira "Confirmar?" antes de
  // valer. Era uma linha a mais em cada amigo da lista antiga — aqui está
  // ao lado de quem é a pessoa, e não a um toque de distância por engano.
  const [confirmando, setConfirmando] = useState(false);

  const info = nomes[amigoPerfilAberto.id] || {};
  const { numeros } = useEstatisticas(amigoPerfilAberto.id);
  const nome = info.nome || amigoPerfilAberto.nome || "Leitor";
  // O link curto deste perfil (estanty.com.br/<nick>). Só com o @nick à
  // vista: perfil que não mostra o @ a quem visita não ganha link dele.
  const linkDoPerfil = enderecoDoPerfil(info.nick);
  const compartilharPerfil = async () => {
    const r = await compartilhar({
      titulo: "Estanty",
      texto: `${nome} no Estanty`,
      url: linkDoPerfil,
    });
    if (r === "compartilhado" || r === "cancelado") return;
    mostrarToast(
      r === "copiado" ? "Link do perfil copiado!" : `Não consegui copiar. O link é ${linkDoPerfil}`
    );
  };

  // ---------- a aparência é de quem é dono desta estante ----------
  // Lida pela CHAVE da pessoa, e não de um "perfil aberto agora": é isso
  // que faz trocar de A para B mostrar B, e faz a resposta atrasada de A
  // cair na gaveta de A em vez de pintar B. Ver o comentário de
  // `aparencias` no socialSlice.
  //
  // Enquanto ela não chega — e num banco sem a migração, onde ela nunca
  // chega —, o perfil desenha como desenhava antes deste recurso.
  const aparencia = aparencias[amigoPerfilAberto.id] || {};
  const destaque = estiloDeAcento(aparencia.cor);
  // A mesma grade sem buracos do seu Perfil (ver `alvenaria.js`).
  const alvenaria = useAlvenaria();

  const relacao = relacaoCom(user && user.id, amigoPerfilAberto.id, { amizades, seguindo });
  const botao = acaoDeSeguir(relacao);

  // ---------- o perfil parou de assumir amizade ----------
  // Antes daqui a tela pedia a estante sempre e engolia a recusa: quem
  // abrisse o perfil de alguém que não é amigo via "Carregando…" até
  // fechar. Agora ela pergunta antes — pelo espelho de lib/relacao.js,
  // que é a mesma regra que o banco aplica na `estante_do_perfil`.
  //
  // `info.estanteVisivel` é nulo enquanto os nomes não chegaram (e
  // também num banco onde o SQL ainda não rodou). `podeVerEstante` cai
  // no padrão `amigos` nos dois casos, que é o que o banco faz com o
  // `coalesce` da política — a tela não fica mais aberta que ele.
  const verEstante = podeVerEstante(relacao, info.estanteVisivel);

  const favoritas = (obras || []).filter((o) => o.favorite && !estaArquivada(o));

  // ---------- Etapa 8: a ordem que o DONO escolheu vale aqui também ----------
  // Ela chega pela `aparencia_publica`, junto do resto da personalização.
  // Se ela valesse só no perfil do dono, o que ele arruma para si não
  // seria o que os amigos veem — e o perfil do dono existe justamente
  // para ele conferir como os outros o veem.
  //
  // O mapa é menor que o do `Perfil.jsx`, e de propósito: sequência,
  // título, "No ar", diário e amigos não descem para quem visita. O
  // `flatMap` do `desenhar` pula o id sem bloco, então não há lista de
  // exceções a manter em lugar nenhum — basta não ter a chave.
  const blocos = {
    destaques: <DestaquesCard ids={aparencia.destaques} obras={obras} />,
    // `leituras` vazio de propósito: a lista de capítulos com hora é
    // privada e não desce para ninguém. Sem ela, a regra automática cai
    // no `updated_at` das obras em "lendo" — que é dado que quem vê a
    // estante já vê — e o resultado pode diferir do que o dono vê no
    // próprio perfil. Diferir é o preço de não abrir o diário de leitura
    // de alguém.
    //
    // Sem `aoAbrir`: quem visita não edita obra dos outros.
    "lendo-agora": (
      <LendoAgoraCard
        obras={obras}
        leituras={[]}
        escolhida={aparencia.lendoAgora}
        ordem={aparencia.ordemModulos}
      />
    ),
    // Sem `aoAbrir`, então vazio é invisível: ninguém abre o perfil de
    // outra pessoa para ler que ela não escolheu nada. E a resenha não
    // chega aqui — a `estante_do_perfil` não devolve a coluna —, então o
    // que sai é capa e nota.
    "obra-da-vez": (
      <ObraDaVezCard obras={obras} escolhida={aparencia.obraDaVez} ordem={aparencia.ordemModulos} />
    ),
  };

  // O mapa é argumento porque o do acervo só pode ser montado depois de
  // as obras chegarem — `agruparStats(null)` não é pergunta que valha a
  // pena responder.
  const desenhar = (familia, mapa) =>
    modulosVisiveis(aparencia.ordemModulos, familia).flatMap((id) =>
      mapa[id] ? [<Fragment key={id}>{mapa[id]}</Fragment>] : []
    );

  useEffect(() => {
    if (!verEstante) return;
    let vivo = true;
    setObras(null);
    setErro(false);
    social
      .obrasDoAmigo(amigoPerfilAberto.id)
      .then((o) => {
        if (vivo) setObras(o);
      })
      .catch(() => {
        if (!vivo) return;
        setErro(true);
        mostrarToast("Não foi possível abrir o perfil.");
      });
    return () => {
      vivo = false;
    };
  }, [amigoPerfilAberto.id, mostrarToast, verEstante]);

  // Perfil de quem não é amigo não vem no `nomes` do `carregarSocial` —
  // é o caso das sugestões. Sem isto a tela cai no padrão `amigos` e diz
  // "estante fechada" sobre quem tem a estante em `publico`.
  useEffect(() => {
    garantirPerfilDe(amigoPerfilAberto.id);
    garantirAparenciaDe(amigoPerfilAberto.id);
  }, [amigoPerfilAberto.id, garantirPerfilDe, garantirAparenciaDe]);

  // ---------- as listas ----------
  // Consulta separada da estante porque a resposta é outra (nome,
  // contagem e capas, e nunca o `share_id` — ver
  // supabase/listas-no-perfil.sql). Falha em silêncio: não conseguir
  // listar as coleções não pode derrubar o perfil, que é o que a pessoa
  // veio ver. E enquanto o SQL não for rodado a chamada falha para todo
  // mundo, com o mesmo efeito — o cartão não aparece.
  useEffect(() => {
    if (!verEstante) return;
    let vivo = true;
    const de = amigoPerfilAberto.id;
    colecaoService
      .listasDoPerfil(de)
      .then((itens) => vivo && setListas({ de, itens }))
      .catch(() => vivo && setListas({ de, itens: [] }));
    return () => {
      vivo = false;
    };
  }, [amigoPerfilAberto.id, verEstante]);

  // O carimbo do dono valendo: estado de OUTRO perfil não é meu estado.
  const minhasListas = listas && listas.de === amigoPerfilAberto.id ? listas.itens : null;
  const abertaAgora = aberta && aberta.de === amigoPerfilAberto.id ? aberta.nome : null;

  // Tocar na lista aberta fecha; tocar noutra troca. Sem esta segunda
  // parte, abrir a segunda lista deixaria as obras da primeira na tela
  // até a resposta chegar.
  const abrirLista = async (nome) => {
    const de = amigoPerfilAberto.id;
    if (abertaAgora === nome) {
      setAberta(null);
      return;
    }
    setAberta({ de, nome });
    setObrasDaLista(null);
    try {
      const itens = await colecaoService.listaDoPerfil(de, nome);
      setObrasDaLista({ de, nome, itens });
    } catch (e) {
      setObrasDaLista({ de, nome, itens: [] });
      mostrarToast("Não foi possível abrir a lista.");
    }
  };

  const amizade = amizades.find(
    (a) =>
      a.status === "aceita" && (a.de === amigoPerfilAberto.id || a.para === amigoPerfilAberto.id)
  );

  const desfazer = async () => {
    if (!confirmando) {
      setConfirmando(true);
      return;
    }
    // Mesma porta do aceitar/recusar: quem tira a linha da lista é o
    // store. Antes daqui saía a chamada crua ao serviço mais um
    // `carregarSocial(true)`, e a amizade desfeita voltava à tela se a
    // releitura falhasse — o mesmo defeito do convite aceito.
    if (await responderAmizade(amizade.id, false)) {
      mostrarToast("Amizade desfeita.");
      fecharPerfilAmigo();
    } else {
      setConfirmando(false);
    }
  };

  return (
    // Repetição do que o `#app-view` já faz — quem pinta o cabeçalho, o
    // rail e a barra de baixo com a cor de Ana é o HomePage.jsx. Aqui o
    // valor é o mesmo, e fica pelo motivo explicado no Perfil.jsx: toda
    // superfície que pertence a alguém declara de quem ela é, e assim
    // esta tela continua correta renderizada sozinha.
    //
    // Num CONTÊINER e nunca no `<html>`: fechar o perfil desmonta o
    // elemento e leva a variável junto, que é o que faz a cor sair.
    <div
      ref={alvenaria}
      className={`perfil-page ${classeDeAcento(aparencia.cor)}`}
      style={destaque}
    >
      <div className="perfil-topbar-row">
        <button className="perfil-voltar" onClick={fecharPerfilAmigo}>
          ← Voltar
        </button>
        {/* O "⋯" fica na barra de cima, longe de "Ver estante" e de
            "Seguir": denunciar é raro e não deve dividir vizinhança com
            o que se toca todo dia. */}
        <MenuAcoes rotulo="Mais ações neste perfil">
          {/* O link curto (estanty.com.br/<nick>) primeiro: é o que se
              usa de verdade, e não é ação perigosa como as de baixo. */}
          {linkDoPerfil && (
            <button role="menuitem" onClick={compartilharPerfil}>
              Compartilhar perfil
            </button>
          )}
          <button
            role="menuitem"
            className="danger"
            onClick={() =>
              abrirDenuncia({ tipo: "perfil", alvoId: amigoPerfilAberto.id, titulo: nome })
            }
          >
            Denunciar perfil
          </button>
          {/* Bloquear fica DEPOIS de denunciar, e não antes: denunciar
              é o que resolve o problema para os outros também, e é o que
              a moderação precisa receber. Bloquear resolve só para você.
              Quem já bloqueou vê "Desbloquear" no mesmo lugar — a lista
              inteira mora nas Configurações. */}
          <button
            role="menuitem"
            className="danger"
            onClick={() =>
              jaBloqueado
                ? desbloquearPessoa(amigoPerfilAberto.id)
                : abrirBloqueio({ id: amigoPerfilAberto.id, nome })
            }
          >
            {jaBloqueado ? "Desbloquear" : "Bloquear"}
          </button>
        </MenuAcoes>
      </div>

      <section className="perfil-card">
        <span className="perfil-handle">Leitor</span>
        <div className="perfil-hero-top">
          <Avatar
            classe="perfil-avatar nao-clicavel"
            url={info.avatarUrl}
            nome={nome}
            moldura={aparencia.moldura}
            corMoldura={aparencia.molduraCor}
            cor={aparencia.cor}
            animarMoldura
          />
          <div className="perfil-hero-texto">
            <h2 className="perfil-hero-nome display">
              <NomeComSelo
                className="empilhado"
                nome={nome}
                nick={info.nick || null}
                titulo={aparencia.titulo || info.titulo || null}
                insignias={insigniasGuardadas(aparencia.insignias || info.insignias)}
                status={statusEmUso(aparencia.statusExpiraEm !== undefined ? aparencia : info)}
              />
            </h2>
            {/* Um botão que abre uma tela vazia é pior do que um botão
                que não existe: ver o cabeçalho de lib/relacao.js. */}
            {verEstante && (
              <button
                className="perfil-pill social"
                onClick={() => abrirEstanteAmigo(amigoPerfilAberto.id, nome)}
              >
                Ver estante
              </button>
            )}
          </div>
        </div>
        {info.bio && <p className="perfil-bio">{info.bio}</p>}

        {/* ---------- o nível de quem se visita ----------
            Os quatro totais vêm da mesma RPC que a "Maior maratona" já
            pede, e o hook compartilha a promessa: abrir este perfil
            continua custando uma ida só.

            `mostrarNivel` chega da `aparencia_publica`. Ele é
            preferência de EXIBIÇÃO e não segredo — quem chegou até aqui
            já pode somar os mesmos totais —, e por isso mora na tela e
            não numa função estreita no banco. */}
        <NivelBarra totais={numeros && numeros.totais} mostrar={aparencia.mostrarNivel !== false} />

        {/* Seguir e ser amigo CONVIVEM: são níveis, não alternativas.
            Por isso o botão aparece mesmo para quem já é amigo — a
            regra é uma só e mora em lib/relacao.js.

            Só some enquanto `seguindo` é null (ainda não sei quem eu
            sigo): desenhar antes faria o botão piscar de "Seguir" para
            "Seguindo" assim que a resposta chegasse. */}
        {botao && seguindo !== null && (
          <button
            className={`perfil-seguir ${relacao.euSigo ? "seguindo" : ""}`}
            onClick={() => alternarSeguir(amigoPerfilAberto.id)}
            title={botao.titulo}
            aria-pressed={relacao.euSigo}
          >
            {botao.rotulo}
          </button>
        )}

        {amizade && (
          <button
            className={`perfil-desfazer ${confirmando ? "confirmando" : ""}`}
            onClick={desfazer}
            onBlur={() => setConfirmando(false)}
          >
            {confirmando ? "Confirmar? Desfazer amizade" : "Desfazer amizade"}
          </button>
        )}
      </section>

      {/* ---------- a vitrine, com a mesma trava de visibilidade ----------
          `obras` é o que a `estante_do_perfil` deixou passar; o que não
          está lá não vira capa. Estante fechada é `obras === null`, e a
          família inteira some junto — a personalização não abre porta
          nenhuma que a `visibilidade` e o bloqueio já tenham fechado.

          A ORDEM de dentro é a que o dono escolheu (Etapa 8): ver o
          `blocos` lá em cima. */}
      {/* Logo depois de quem a pessoa é, e antes da vitrine dela: a
          primeira pergunta de quem visita um amigo é o que os dois têm
          em comum. Só com a estante dele à vista — sem ela não há o que
          comparar, e a trava de visibilidade vale aqui também. */}
      {verEstante && obras && <AfinidadeCard obrasDele={obras} nome={nome} />}

      {verEstante && desenhar("identidade", blocos)}

      {!verEstante ? (
        <>
          <section className="perfil-card">
            {/* Diz o que ESTA pessoa escolheu, e não "você não tem
                permissão": o controle é dela, e a tela não deve sugerir
                que há um jeito de contornar. */}
            <p className="perfil-empty">
              {nome} mantém a estante fechada. Quem escolhe quem vê é cada um, em Perfil ›
              Configurações.
            </p>
          </section>
          {/* Os depoimentos são sobre a PESSOA, não sobre a estante: quem
              fechou a estante e deixou o perfil aberto continua com os
              depoimentos aprovados à vista. A RLS de `depoimentos` olha
              a `visibilidade` do perfil, e não a `estante_visivel`. */}
          <DepoimentosCard
            dono={amigoPerfilAberto.id}
            nome={nome}
            ordem={aparencia.ordemModulos}
            podeEscrever={podeEscrever(relacao)}
          />
        </>
      ) : erro ? (
        <p className="perfil-empty" style={{ marginTop: 20 }}>
          Não deu para carregar a estante agora.
        </p>
      ) : !obras ? (
        <p className="perfil-empty" style={{ marginTop: 20 }}>
          Carregando…
        </p>
      ) : (
        <>
          {desenhar("acervo", {
            "stats-anime": (
              <StatsCard
                titulo="Anime, séries & filmes"
                dados={agruparStats(obras, TIPOS_ANIME)}
                tipoRef={{ tipo: "anime" }}
                mostrarBotao={false}
              />
            ),
            "stats-manga": (
              <StatsCard
                titulo="Mangá & livros"
                cor="verde"
                dados={agruparStats(obras, TIPOS_MANGA)}
                tipoRef={{ tipo: "manga" }}
                mostrarBotao={false}
              />
            ),
            favoritos: (
              <section className="perfil-card">
                <span className="perfil-handle alt">Favoritos</span>
                <h3 className="perfil-section-title display">Obras favoritas</h3>
                {favoritas.length === 0 ? (
                  <p className="perfil-empty">Nada favoritado ainda.</p>
                ) : (
                  <div className="perfil-fav-grid">
                    {favoritas.map((o) => (
                      <div className="perfil-fav-item somente-ver" key={o.id}>
                        <Capa url={o.cover_url} nome={o.name} />
                        <span className="perfil-fav-nome">{o.name}</span>
                        {/* A anotação que o dono marcou. Chega junto das obras
                        (`obrasDoAmigo`), já filtrada pela
                        `estante_do_perfil` — aqui não há decisão de
                        visibilidade a tomar, e um `if` a mais daria a
                        impressão de que ela protege alguma coisa.

                        Cortada em duas linhas por CSS: a célula tem 88px
                        e a grade tem de continuar sendo uma grade. Quem
                        quiser o texto inteiro abre a estante, onde ele
                        aparece sem corte. */}
                        {o.nota && <span className="perfil-fav-nota">{o.nota}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ),
            // `leituras` vazio de novo: o histórico com hora é privado,
            // e por isso a maratona de quem se visita vem do banco (a
            // `estatisticas_publicas`, atrás da mesma `pode_ver_estante`)
            // e sem a lista de obras do dia.
            maratona: (
              <MaratonaCard
                dono={amigoPerfilAberto.id}
                obras={obras}
                leituras={[]}
                ordem={aparencia.ordemModulos}
              />
            ),
            // `meu` falso: lista despublicada some em silêncio para quem
            // visita, e só o dono recebe o aviso.
            "lista-destaque": (
              <ListaDestaqueCard share={aparencia.listaDestaque} ordem={aparencia.ordemModulos} />
            ),
            // Quem escreve é amigo aceito (`podeEscrever`); quem lê é
            // quem a RLS deixa — a lista já chega filtrada, e o cartão
            // some sozinho quando não há nada a mostrar nem a escrever.
            depoimentos: (
              <DepoimentosCard
                dono={amigoPerfilAberto.id}
                nome={nome}
                ordem={aparencia.ordemModulos}
                podeEscrever={podeEscrever(relacao)}
              />
            ),
          })}

          {/* ---------- as listas ----------
              O cartão só existe quando há lista: quem não publicou
              nenhuma não precisa de um cartão dizendo isso, e quem não
              rodou o SQL cai no mesmo caminho (a chamada falha e vira
              lista vazia). Nada aparece, nada explica o que não há. */}
          {minhasListas && minhasListas.length > 0 && (
            <section className="perfil-card">
              <span className="perfil-handle alt">Listas</span>
              <h3 className="perfil-section-title display">Listas no perfil</h3>
              <ul className="perfil-listas">
                {minhasListas.map((l) => (
                  <li key={l.nome}>
                    <button
                      type="button"
                      className="perfil-lista-item"
                      onClick={() => abrirLista(l.nome)}
                      aria-expanded={abertaAgora === l.nome}
                    >
                      <span className="perfil-lista-capas" aria-hidden="true">
                        {(l.capas || []).slice(0, 4).map((c, i) => (
                          <Capa key={i} url={c} nome="" />
                        ))}
                      </span>
                      <span className="perfil-lista-texto">
                        <strong>{l.nome}</strong>
                        <span className="label-hint">
                          {l.itens} {l.itens === 1 ? "obra" : "obras"}
                        </span>
                      </span>
                    </button>

                    {abertaAgora === l.nome && (
                      <div className="perfil-fav-grid">
                        {!obrasDaLista || obrasDaLista.nome !== l.nome ? (
                          <p className="perfil-empty">Carregando…</p>
                        ) : (
                          obrasDaLista.itens.map((o) => (
                            <div className="perfil-fav-item somente-ver" key={o.id}>
                              <Capa url={o.cover_url} nome={o.name} />
                              <span className="perfil-fav-nome">{o.name}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
