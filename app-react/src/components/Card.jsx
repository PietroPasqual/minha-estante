import { memo, useEffect, useId, useRef, useState } from "react";
import { useStore } from "../store/useStore";
import {
  STATUS,
  fmtChap,
  tipoDe,
  statusLabel,
  tempoRel,
  hostOf,
  progressoDe,
} from "../lib/helpers";
import {
  IconLapis,
  IconLixeira,
  IconeTipo,
  IconCompartilhar,
  IconRelogio,
  IconLivroAberto,
  IconCaixa,
  IconImagem,
  IconCadeado,
  IconEstrela,
} from "./Icons";
import { tagsVisiveis, estaArquivada } from "../lib/arquivo";
import { semRepetir } from "../lib/tags";
import { volumeDe, rotuloDe } from "../lib/volumes";
import { seloDeReleitura, capTravado, statusTravado, avisoDeStatusTravado } from "../lib/releitura";
import { seloDaComunidade } from "../lib/comunidade";
import { vibrar } from "../lib/navegador";
import { linkDeCompra } from "../lib/afiliado";
import Capa from "./Capa";
import { focarAbaAposMudanca } from "../lib/foco-estante";

// ---------- Selos do card (tipo, nota e o que destoa) ----------
function Badges({ obra, nota }) {
  const t = tipoDe(obra);
  const partes = [];

  if (obra.tipo && obra.tipo !== "manga") {
    partes.push(
      <span className="badge tipo" key="tipo">
        <IconeTipo tipo={obra.tipo} /> {t.label}
        {obra.temporada ? ` · T${obra.temporada}` : ""}
      </span>
    );
  }
  if (obra.rating !== null && obra.rating !== undefined) {
    partes.push(
      <span className="badge rating" key="nota">
        ★ {fmtChap(obra.rating)}/10
      </span>
    );
  }
  // ---------- logo depois da SUA nota, e não em outro canto ----------
  // Os dois números respondem à mesma pergunta ("quanto vale?") e só
  // fazem sentido lado a lado: separados, o da comunidade viraria mais um
  // número solto na fileira. O contorno em vez do fundo cheio é o que
  // diz, sem palavra nenhuma, que este não é seu — ver .badge.comunidade
  // no CSS.
  const daComunidade = seloDaComunidade(nota);
  if (daComunidade) {
    partes.push(
      <span
        className="badge comunidade"
        key="comunidade"
        title={daComunidade.descricao}
        aria-label={daComunidade.descricao}
      >
        {daComunidade.texto}
      </span>
    );
  }
  // Só a partir da segunda: um "1ª vez" em toda obra da estante seria
  // ruído, e o que interessa é justamente o que destoa.
  const selo = seloDeReleitura(obra);
  if (selo) {
    partes.push(
      <span className="badge releitura" key="releitura">
        ↺ {selo}
      </span>
    );
  }
  if (obra.novos > 0) {
    partes.push(
      <span className="badge novos" key="novos">
        🆕 {obra.novos} novo{obra.novos > 1 ? "s" : ""}
      </span>
    );
  }
  if (obra.pub_status === "pausada") {
    partes.push(
      <span className="badge pausada" key="pausada">
        ⏸ Pausada
      </span>
    );
  }

  if (!partes.length) return null;
  return <div className="badges">{partes}</div>;
}

// ---------- o que é contexto, e não manchete ----------
// O card chegou a ter nove sinais disputando o olho ao mesmo tempo:
// status, estrela, título, nota, "Faltam 326", duas ou três tags, a hora
// e o capítulo. Cada um em pílula própria, todos com o mesmo peso — e
// quando tudo grita, nada é lido. A validação de UX/UI de 12/2026
// (`docs/VALIDACAO-UX-UI.md`, item UI 01) mediu isso nas capturas.
//
// A face fica com quatro coisas de primeira leitura: capa, título, nota
// e progresso (o número e a barra). Os selos que DESTOAM continuam
// pílulas — tipo, capítulo novo, pausada, releitura —, porque são
// exceção e precisam ser vistos. O resto vira texto miúdo na linha da
// hora: quanto falta (que o "374 / 700" e a barra já dizem), o volume,
// as tags e a resenha.
//
// As classes `badge behind` e `badge uptodate` ficam: é por elas que o
// vermelho e o verde de status são travados (`vermelho-semantico.test.js`)
// e que o acento neutro os repinta. O `.card-sinais` só tira a pílula.
function Sinais({ obra, alternarTag, abrirHistorico }) {
  const partes = [];
  if (obra.last_chapter !== null && obra.last_chapter !== undefined) {
    const faltam = Number(obra.last_chapter) - Number(obra.chapter || 0);
    partes.push(
      faltam > 0 ? (
        <span className="badge behind" key="falta">
          Faltam {fmtChap(faltam)}
        </span>
      ) : (
        <span className="badge uptodate" key="emdia">
          Em dia ✓
        </span>
      )
    );
  }
  // Suprimido quando a obra já tem `temporada`: ali a entrada JÁ é uma
  // temporada só, e mostrar as duas coisas se contradiria.
  const vol = obra.temporada ? null : volumeDe(obra.volumes, obra.chapter);
  if (vol !== null) {
    partes.push(
      <span className="badge volume" key="vol">
        {rotuloDe(obra.tipo).selo(vol)}
      </span>
    );
  }
  // a mesma tag em duas grafias na obra ("Drama" e "drama") vira uma só
  semRepetir(tagsVisiveis(obra)).forEach((tag) => {
    partes.push(
      <button
        type="button"
        className="card-tag"
        key={"t" + tag}
        onClick={() => alternarTag(tag)}
        title="Filtrar por esta tag"
      >
        #{tag}
      </button>
    );
  });
  // ---------- a resenha aparece no card ----------
  // Ela só existia dentro de ⋯ → Histórico: quem escreveu esquecia que
  // tinha escrito, e quem visitava nem sabia que havia. O sinal abre o
  // mesmo histórico, onde ela se lê e se edita.
  if (obra.resenha && abrirHistorico) {
    partes.push(
      <button
        type="button"
        className="card-tag"
        key="resenha"
        onClick={() => abrirHistorico(obra)}
        title="Ler a resenha"
      >
        💬 Resenha
      </button>
    );
  }
  if (!partes.length) return null;
  return <span className="card-sinais">{partes}</span>;
}

// ---------- Card da obra ----------
// Antes isso era uma string gigante montada com innerHTML, e todo botão
// dependia de delegação de evento. Aqui cada botão carrega sua própria
// ação, e o React redesenha só o pedaço que mudou.
function CardBase({ obra, confirmando, novos = 0, selecionada = false }) {
  // Seletores um a um de propósito: `useStore()` sem seletor assina o
  // estado inteiro, então QUALQUER mudança (um toast, o progresso da
  // conferência) redesenhava todos os cards da estante — o memo() lá
  // embaixo não ajuda nesse caso, porque a assinatura é do componente.
  // As ações são referências fixas; só o modo de seleção varia, e como
  // booleano ele só muda quando a seleção começa ou termina.
  const mudarCap = useStore((s) => s.mudarCap);
  const toggleFavorito = useStore((s) => s.toggleFavorito);
  const mudarStatus = useStore((s) => s.mudarStatus);
  const abrirForm = useStore((s) => s.abrirForm);
  const pedirExclusao = useStore((s) => s.pedirExclusao);
  const definirCap = useStore((s) => s.definirCap);
  const reler = useStore((s) => s.reler);
  const recomendar = useStore((s) => s.recomendar);
  const abrirHistorico = useStore((s) => s.abrirHistorico);
  const abrirCitacao = useStore((s) => s.abrirCitacao);
  const alternarArquivo = useStore((s) => s.alternarArquivo);
  const iniciarSessaoLeitura = useStore((s) => s.iniciarSessaoLeitura);
  const alternarSelecao = useStore((s) => s.alternarSelecao);
  const registrarCapaQuebrada = useStore((s) => s.registrarCapaQuebrada);
  const confirmarCapaFuncionando = useStore((s) => s.confirmarCapaFuncionando);
  const modoSelecao = useStore((s) => s.selecionadas.length > 0);
  // Booleano, então assiná-lo só redesenha os cards quando a chave vira
  // em Configurações → Aparência — que é exatamente quando eles têm de
  // mudar. Ver `mostrarNotasNoCard` no uiSlice.
  const mostrarNotas = useStore((s) => s.mostrarNotasNoCard);

  const notaComunidade = useStore((s) =>
    obra.midia_id ? s.notasComunidade[obra.midia_id] : undefined
  );
  const alternarTag = useStore((s) => s.alternarTag);
  const acompanharMudanca =
    (acao) =>
    (...args) => {
      const cartao = document.activeElement?.closest(".card");
      const resultado = acao(...args);
      focarAbaAposMudanca(args[0], cartao);
      return resultado;
    };
  return (
    <CardConteudo
      obra={obra}
      confirmando={confirmando}
      novos={novos}
      selecionada={selecionada}
      modoSelecao={modoSelecao}
      mostrarNotas={mostrarNotas}
      notaComunidade={notaComunidade}
      acoes={{
        mudarCap: acompanharMudanca(mudarCap),
        toggleFavorito: acompanharMudanca(toggleFavorito),
        mudarStatus: acompanharMudanca(mudarStatus),
        abrirForm,
        pedirExclusao: acompanharMudanca(pedirExclusao),
        definirCap: async (id, valor) => {
          const cartao = document.activeElement?.closest(".card");
          await definirCap(id, valor);
          focarAbaAposMudanca(id, cartao);
        },
        reler: acompanharMudanca(reler),
        recomendar,
        abrirHistorico,
        abrirCitacao,
        alternarArquivo: (id) => {
          const resultado = alternarArquivo(id);
          // O cartão sai da lista ao arquivar: a aba é uma âncora que
          // permanece disponível depois da ação.
          document.getElementById(`aba-${useStore.getState().aba}`)?.focus();
          return resultado;
        },
        iniciarSessaoLeitura,
        alternarSelecao,
        registrarCapaQuebrada,
        confirmarCapaFuncionando,
        alternarTag,
      }}
    />
  );
}

// A estante e a demo compartilham o mesmo cartão. Só a estante conecta
// as ações à loja; a demo recebe callbacks que alteram seus exemplos.
export function CardConteudo({
  obra,
  confirmando = false,
  novos = 0,
  selecionada = false,
  modoSelecao = false,
  mostrarNotas = true,
  notaComunidade,
  acoes,
  atualizacao,
  className = "",
  permitirSelecao = true,
  capaAlt,
}) {
  const botaoMenu = useRef(null);
  const botaoCap = useRef(null);
  const botaoAvancar = useRef(null);
  const focoCap = useRef(false);
  const listaMenu = useRef(null);
  const entradaMenu = useRef(0);
  const idMenu = useId();
  // ---------- o progresso "sobe" na vista ----------
  // O número troca antes de o olho ler; o pulo dele e o brilho da barra
  // (`.pulo` e `.brilho` no CSS) dizem que mudou. Comparar na renderização
  // evita um efeito só para ligar a marca; o timer só a desliga. O
  // `prefers-reduced-motion` global zera a animação.
  const [capVisto, setCapVisto] = useState(obra.chapter);
  const [subiu, setSubiu] = useState(false);
  if (capVisto !== obra.chapter) {
    setCapVisto(obra.chapter);
    setSubiu(true);
  }
  useEffect(() => {
    if (!subiu) return;
    const t = setTimeout(() => setSubiu(false), 320);
    return () => clearTimeout(t);
  }, [subiu, capVisto]);
  const {
    mudarCap,
    toggleFavorito,
    mudarStatus,
    abrirForm,
    pedirExclusao,
    definirCap,
    reler,
    recomendar,
    abrirHistorico,
    abrirCitacao,
    alternarArquivo,
    iniciarSessaoLeitura,
    alternarSelecao,
    registrarCapaQuebrada,
    confirmarCapaFuncionando,
    alternarTag,
  } = acoes;

  // Pressionar e segurar começa a seleção múltipla (padrão de app de
  // celular). Três cuidados aprendidos na prática:
  //  - segurar um BOTÃO do card (+, ★, editar…) não deve selecionar;
  //  - o clique que chega junto com o soltar não pode desmarcar o que
  //    o próprio segurar acabou de marcar;
  //  - rolar a tela com o dedo em cima de um card não é segurar. Quando
  //    o navegador assume a rolagem ele manda "pointercancel" e para de
  //    mandar "pointerup" — sem ouvir isso, meio segundo de rolagem
  //    jogava a estante em modo de seleção sozinha.
  const segurar = useRef(null);
  const acabouDeSegurar = useRef(false);
  const inicio = useRef({ x: 0, y: 0 });

  const iniciarSegurar = (e) => {
    if (modoSelecao || !permitirSelecao) return;
    if (e.target.closest("button, a, select, input, textarea")) return;
    inicio.current = { x: e.clientX, y: e.clientY };
    segurar.current = setTimeout(() => {
      acabouDeSegurar.current = true;
      // ---------- o toque que diz "pode soltar" ----------
      // São 500ms de dedo parado sem nada confirmando que funcionou, e a
      // resposta é só visual — que quem está segurando muitas vezes nem
      // olha, porque está esperando SENTIR. É o único gesto do app sem
      // confirmação imediata, e por isso o único que vibra.
      //
      // Não faz nada no iPhone: a Apple nunca implementou
      // `navigator.vibrate`. Esperado, e nada aqui depende disso — o
      // `vibrar` devolve false e a seleção acontece igual.
      vibrar();
      alternarSelecao(obra.id);
    }, 500);
  };
  const cancelarSegurar = () => {
    clearTimeout(segurar.current);
    segurar.current = null;
  };
  // o dedo nunca fica imóvel: só desiste quando andou de verdade
  const talvezCancelar = (e) => {
    if (!segurar.current) return;
    const andou = Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y);
    if (andou > 10) cancelarSegurar();
  };
  // Fora do modo de seleção o card não tem clique próprio; o que existe
  // é a captura abaixo, que só age quando a seleção está ativa.
  const aoClicar = () => {
    if (acabouDeSegurar.current) acabouDeSegurar.current = false;
  };
  const [editandoCap, setEditandoCap] = useState(false);
  const [notasAbertas, setNotasAbertas] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);

  useEffect(() => {
    if (!editandoCap && focoCap.current) {
      focoCap.current = false;
      (botaoCap.current || botaoAvancar.current)?.focus();
    }
  }, [editandoCap]);

  const fecharEdicaoCap = async (campo, salvar, devolverFoco = false) => {
    focoCap.current = devolverFoco;
    setEditandoCap(false);
    // Apagar ou deixar um número inválido nunca deve zerar a leitura.
    if (!salvar || !campo.checkValidity()) return;
    await definirCap(obra.id, campo.value);
    // A finalização pode trocar o número por Reler após a gravação.
    if (devolverFoco)
      setTimeout(() => {
        if (document.activeElement === document.body)
          (botaoCap.current || botaoAvancar.current)?.focus();
      }, 0);
  };

  // O foco entra no menu ao abrir. Clique fora ou foco em outro controle
  // fecha sem desviar a ação da pessoa; Escape volta ao botão abridor.
  useEffect(() => {
    if (!menuAberto) return;
    let ponteiroAtivo = false;
    const itens = listaMenu.current?.querySelectorAll('[role="menuitem"]');
    const indice = entradaMenu.current === -1 ? itens.length - 1 : 0;
    itens[indice]?.focus();
    const fora = (e) => {
      if (!listaMenu.current?.contains(e.target) && !botaoMenu.current?.contains(e.target))
        setMenuAberto(false);
    };
    // A lista ocupa espaço no cartão. Fechar no pointerdown moveria o
    // botão de outro cartão antes de a pessoa completar o clique.
    const iniciarPonteiro = () => {
      ponteiroAtivo = true;
    };
    const terminarPonteiro = () => {
      ponteiroAtivo = false;
    };
    const clicar = (e) => {
      terminarPonteiro();
      fora(e);
    };
    const mudarFoco = (e) => {
      if (!ponteiroAtivo) fora(e);
    };
    document.addEventListener("pointerdown", iniciarPonteiro, true);
    document.addEventListener("pointercancel", terminarPonteiro, true);
    document.addEventListener("keydown", terminarPonteiro, true);
    document.addEventListener("click", clicar);
    document.addEventListener("focusin", mudarFoco);
    return () => {
      document.removeEventListener("pointerdown", iniciarPonteiro, true);
      document.removeEventListener("pointercancel", terminarPonteiro, true);
      document.removeEventListener("keydown", terminarPonteiro, true);
      document.removeEventListener("click", clicar);
      document.removeEventListener("focusin", mudarFoco);
    };
  }, [menuAberto]);

  const fecharMenu = () => {
    setMenuAberto(false);
    botaoMenu.current?.focus();
  };
  const abrirMenu = (ultimo = false) => {
    entradaMenu.current = ultimo ? -1 : 0;
    if (menuAberto) {
      const itens = listaMenu.current.querySelectorAll('[role="menuitem"]');
      itens[ultimo ? itens.length - 1 : 0]?.focus();
    } else setMenuAberto(true);
  };
  const noTecladoDoMenu = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      fecharMenu();
      return;
    }
    if (e.key === "Tab") {
      // Deixa o Tab seguir a ordem dos controles a partir do abridor.
      fecharMenu();
      return;
    }
    const itens = [...listaMenu.current.querySelectorAll('[role="menuitem"]')];
    const atual = itens.indexOf(document.activeElement);
    let proximo;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") proximo = (atual + 1) % itens.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft")
      proximo = (atual - 1 + itens.length) % itens.length;
    else if (e.key === "Home") proximo = 0;
    else if (e.key === "End") proximo = itens.length - 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    itens[proximo]?.focus();
  };
  const t = tipoDe(obra);
  const unidade = t.unidadeLonga.toLowerCase();
  // `null` quando não há etiqueta de afiliado configurada, ou quando o
  // tipo da obra não é dos que se compram — ver lib/afiliado.js.
  const compra = linkDeCompra(obra);
  const pct = progressoDe(obra);
  const travado = capTravado(obra);
  const totalProgresso = obra.last_chapter != null && (
    <span className="cap-total mono">/ {fmtChap(obra.last_chapter)}</span>
  );
  // As duas travas são diferentes: `travado` é a do capítulo (todo
  // finalizado), `statusPreso` é a do status (só quem chegou ao fim de
  // um total conhecido). Ver lib/releitura.js.
  const statusPreso = statusTravado(obra);

  return (
    // O clique aqui NÃO é a ação principal do card: tudo que ele faz —
    // avançar capítulo, favoritar, editar, excluir, abrir o menu — está
    // em botões de verdade, alcançáveis por Tab. O que este `onClick`
    // faz é a seleção múltipla, que começa por SEGURAR o card (padrão de
    // celular) e é interceptada na captura.
    //
    // Pôr `role="button"` e `tabIndex` no artigo seria pior: criaria uma
    // parada de Tab que engole os botões de dentro, e o leitor de tela
    // anunciaria "botão" numa coisa que é um cartão com sete controles.
    //
    // A lacuna real: quem usa só teclado não tem como entrar no modo de
    // seleção. A saída certa é um botão "Selecionar" alcançável por Tab
    // — e ele existe (`selecionarPrimeira`) nas duas larguras: no menu
    // "⋯ Mais" da barra abaixo de 1200px, e no rail acima, onde o menu
    // some. Por isso a regra fica desligada AQUI, e não no arquivo de
    // configuração: ela depende de o botão continuar existindo em
    // algum lugar, e é o rail-nav.test.jsx que prende essa ponta.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <article
      aria-labelledby={`card-titulo-${obra.id}`}
      className={`card ${className} st-${obra.status} ${modoSelecao ? "modo-selecao" : ""} ${selecionada ? "selecionada" : ""} ${estaArquivada(obra) ? "arquivada" : ""}`}
      data-id={obra.id}
      onClick={aoClicar}
      onPointerDown={iniciarSegurar}
      onPointerUp={cancelarSegurar}
      onPointerLeave={cancelarSegurar}
      onPointerCancel={cancelarSegurar}
      onPointerMove={talvezCancelar}
      onContextMenu={(e) => {
        if (modoSelecao) e.preventDefault();
      }}
      onClickCapture={(e) => {
        // no modo seleção, o clique nunca chega aos botões internos:
        // é interceptado aqui e vira marcar/desmarcar
        if (!modoSelecao) return;
        e.preventDefault();
        e.stopPropagation();
        if (acabouDeSegurar.current) {
          acabouDeSegurar.current = false;
          return;
        }
        alternarSelecao(obra.id);
      }}
    >
      {modoSelecao && (
        <span className={`card-check ${selecionada ? "on" : ""}`} aria-hidden="true">
          {selecionada ? "✓" : ""}
        </span>
      )}
      <div className="card-top">
        <span className="status-wrap">
          {/* Obra que chegou ao fim não muda de status por aqui — a
              saída é o Reler, ou sair capítulo novo. Quem garante é o
              `mudarStatus` no store — desabilitar a tela nunca foi
              garantia, e a trava mora lá justamente por isso; isto aqui
              é só para não oferecer o que vai ser recusado. */}
          <select
            className={`status-select ${obra.status}`}
            value={obra.status}
            onChange={(e) => mudarStatus(obra.id, e.target.value, { legenda: true })}
            disabled={statusPreso}
            title={statusPreso ? avisoDeStatusTravado(obra) : undefined}
            aria-label={`Status de ${obra.name}`}
          >
            {Object.keys(STATUS).map((k) => (
              <option value={k} key={k}>
                {statusLabel(obra, k)}
              </option>
            ))}
          </select>
          {/* O cadeado era um emoji no `content` do CSS — colorido, de
              outra família, e do tamanho que o sistema quisesse. Aqui é
              o mesmo SVG traçado dos outros ícones do app, herdando cor
              do texto do seletor. */}
          {statusPreso && <IconCadeado className="status-cadeado" aria-hidden="true" />}
        </span>
        <button
          className={`fav-btn ${obra.favorite ? "on" : ""}`}
          onClick={() => toggleFavorito(obra.id)}
          aria-pressed={!!obra.favorite}
          // O nome vinha do `★` que estava aqui dentro; com o ícone
          // `aria-hidden` no lugar dele, sobrava só o `title` como
          // último recurso do algoritmo de nome acessível. O rótulo diz
          // a mesma coisa, e não depende dessa última casa.
          aria-label={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
          title={obra.favorite ? "Remover dos favoritos" : "Favoritar"}
        >
          <IconEstrela className="fav-ico" aria-hidden="true" />
        </button>
        <span className="card-tools">
          <button
            type="button"
            ref={botaoMenu}
            className={`icon-btn ${menuAberto ? "on" : ""}`}
            onClick={() => (menuAberto ? fecharMenu() : abrirMenu())}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                abrirMenu(e.key === "ArrowUp");
              } else if (e.key === "Escape" && menuAberto) {
                e.preventDefault();
                e.stopPropagation();
                fecharMenu();
              }
            }}
            title="Mais ações"
            aria-label={`Mais ações para ${obra.name}`}
            aria-expanded={menuAberto}
            aria-haspopup="menu"
            aria-controls={menuAberto ? idMenu : undefined}
          >
            ⋯
          </button>
        </span>
      </div>

      {menuAberto && (
        <div
          className="card-menu"
          id={idMenu}
          ref={listaMenu}
          role="menu"
          tabIndex={-1}
          aria-label={`Ações para ${obra.name}`}
          onKeyDown={noTecladoDoMenu}
        >
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="con-btn"
            onClick={() => {
              fecharMenu();
              iniciarSessaoLeitura(obra);
            }}
          >
            <IconLivroAberto aria-hidden="true" /> Modo Foco
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="con-btn"
            onClick={() => {
              fecharMenu();
              abrirHistorico(obra);
            }}
          >
            <IconRelogio aria-hidden="true" /> Histórico
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="con-btn"
            onClick={() => {
              fecharMenu();
              recomendar(obra);
            }}
          >
            <IconCompartilhar aria-hidden="true" /> Recomendar
          </button>
          {/* Um trecho da obra como imagem (CitacaoModal). Só na estante:
              a demo não tem para onde abrir o cartão. */}
          {abrirCitacao && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="con-btn"
              onClick={() => {
                fecharMenu();
                abrirCitacao(obra);
              }}
            >
              <IconImagem aria-hidden="true" /> Citação em cartão
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="con-btn"
            onClick={() => {
              fecharMenu();
              alternarArquivo(obra.id);
            }}
          >
            <IconCaixa aria-hidden="true" /> {estaArquivada(obra) ? "Desarquivar" : "Arquivar"}
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="con-btn"
            onClick={() => {
              fecharMenu();
              abrirForm(obra);
            }}
            aria-label={`Editar ${obra.name}`}
          >
            <IconLapis aria-hidden="true" /> Editar
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={`con-btn card-excluir ${confirmando ? "confirm" : ""}`}
            onClick={() => pedirExclusao(obra.id)}
            aria-label={confirmando ? `Confirmar exclusão de ${obra.name}` : `Excluir ${obra.name}`}
          >
            <IconLixeira aria-hidden="true" /> {confirmando ? "Confirmar?" : "Excluir"}
          </button>
        </div>
      )}

      <div className="card-main">
        <Capa
          alt={capaAlt}
          url={obra.cover_url}
          nome={obra.name}
          tipo={obra.tipo}
          onFalha={(url) => registrarCapaQuebrada(obra.id, url)}
          onCarregou={(url) => confirmarCapaFuncionando(obra.id, url)}
        />
        <div className="card-content">
          <h3 className="card-title display" id={`card-titulo-${obra.id}`}>
            {obra.name}
          </h3>
          <Badges obra={{ ...obra, novos }} nota={notaComunidade} />
          <div className="card-meta">
            {obra.link && (
              <a className="card-link" href={obra.link} target="_blank" rel="noopener noreferrer">
                Ler ↗ <span className="host">{hostOf(obra.link)}</span>
              </a>
            )}
            {/* ---------- o link de compra é DECLARADO ----------
                `rel="sponsored"` é o que a web usa para dizer "esta
                ligação é paga" — sem ele, um buscador trata a indicação
                como recomendação espontânea, que não é. E o `title` diz
                a mesma coisa para quem está lendo a tela: quem clica tem
                direito de saber que o app ganha com aquilo antes de
                clicar, não depois. */}
            {compra && (
              <a
                className="card-comprar"
                href={compra}
                target="_blank"
                rel="sponsored nofollow noopener noreferrer"
                title="Link de afiliado: o Estanty recebe uma comissão da loja, sem custo para você"
              >
                Comprar ↗
              </a>
            )}
            <Sinais obra={obra} alternarTag={alternarTag} abrirHistorico={abrirHistorico} />
            <span className="card-updated mono">{atualizacao ?? tempoRel(obra.updated_at)}</span>
          </div>
        </div>
      </div>

      {/* ---------- a anotação, se a pessoa quiser vê-la aqui ----------
          Ela continua guardada e continua no formulário da obra quando
          esta chave está desligada: o que sai é a exibição no card, não
          o texto. Por isso o desligado não avisa nada e não deixa
          espaço — um card sem anotação é o mesmo de quem nunca escreveu
          uma.

          ---------- a classe era `aberta`, e o CSS esperava `open` ----------
          Enquanto foram duas palavras, tocar na anotação alternava um
          estado que nenhuma regra lia: o `-webkit-line-clamp: 2` nunca
          saía, e o texto longo ficava presa em duas linhas para sempre.
          O `title` dizia "Toque para expandir" e o toque não expandia. */}
      {mostrarNotas && obra.notes && (
        <button
          className={`card-notes ${notasAbertas ? "open" : ""}`}
          onClick={() => setNotasAbertas(!notasAbertas)}
          title={notasAbertas ? "Toque para recolher" : "Toque para expandir"}
          aria-expanded={notasAbertas}
        >
          {obra.notes}
        </button>
      )}

      <div className="card-bottom">
        {/* ---------- Obra finalizada: o capítulo trava ----------
            Nem −, nem +, nem digitar. É a trava que faz a contagem de
            releitura valer alguma coisa: sem ela, "reler" seria rebaixar
            o número à mão, e ninguém saberia se você releu ou se só
            corrigiu um erro de clique. Ver lib/releitura.js.

            A saída depende de COMO ela terminou. Se acabaram os
            capítulos, o seletor acima também está travado e resta o
            Reler (ou sair capítulo novo). Se alguém só marcou como
            finalizada, o seletor continua livre e destrava tudo. */}
        <span className={`cap-controls${travado ? " travado" : ""}`}>
          <span className="cap-label">
            {obra.temporada ? `T${obra.temporada} · ` : ""}
            {t.unidade.toUpperCase()}
          </span>
          {!travado && (
            <button
              className="stepper stepper-menos"
              onClick={() => mudarCap(obra.id, -1)}
              aria-label={`Diminuir ${unidade}`}
            >
              −
            </button>
          )}
          {travado ? (
            <span className="cap-num-static display" title={avisoDeStatusTravado(obra)}>
              {fmtChap(obra.chapter)}
            </span>
          ) : (
            <>
              {editandoCap ? (
                <input
                  className="cap-input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  required
                  autoFocus
                  defaultValue={obra.chapter}
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => fecharEdicaoCap(e.currentTarget, true)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== "Escape") return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.key === "Enter" && !e.currentTarget.reportValidity()) return;
                    fecharEdicaoCap(e.currentTarget, e.key === "Enter", true);
                  }}
                  aria-label={`${t.unidadeLonga} atual de ${obra.name}`}
                />
              ) : (
                <button
                  className={`cap-num display${subiu ? " pulo" : ""}`}
                  ref={botaoCap}
                  onClick={() => setEditandoCap(true)}
                  title={`Editar ${unidade} de ${obra.name}`}
                >
                  {fmtChap(obra.chapter)}
                </button>
              )}
            </>
          )}
          {travado && totalProgresso}
          {/* O mesmo botão acompanha a conclusão e o recomeço, sem perder o foco. */}
          <button
            className={travado ? "btn-reler" : "stepper stepper-mais"}
            ref={botaoAvancar}
            onClick={() => (travado ? reler(obra.id) : mudarCap(obra.id, 1))}
            aria-label={travado ? undefined : `Aumentar ${unidade}`}
            title={travado ? `${t.reVerbo} ${obra.name} do começo` : undefined}
          >
            {travado ? `↺ ${t.reVerbo}` : "+"}
          </button>
          {/* ---------- +10 onde a unidade é miúda ----------
              Capítulo e episódio andam de um em um; página e minuto não:
              avançar quarenta páginas eram quarenta toques. O "+10" só
              aparece nessas duas unidades, e passa pelo mesmo `mudarCap`
              (teto do total, meta da semana, fim da obra). */}
          {!travado && (t.paginas || t.minutos) && (
            <button
              className="stepper stepper-dez"
              onClick={() => mudarCap(obra.id, 10)}
              aria-label={`Aumentar 10 ${unidade}`}
            >
              +10
            </button>
          )}
          {!travado && totalProgresso}
        </span>
      </div>

      {pct !== null && (
        <div
          className="progress"
          role="progressbar"
          aria-label={`Progresso de ${obra.name}`}
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {pct > 0 && (
            <div
              className={`progress-fill ${pct >= 100 ? "done" : ""}${subiu ? " brilho" : ""}`}
              style={{ width: `${pct}%` }}
            />
          )}
        </div>
      )}
    </article>
  );
}

// Memoizado: um card só redesenha quando A SUA obra muda ou quando ele
// entra/sai do estado "Confirmar?". Clicar em outro card não o afeta.
const Card = memo(
  CardBase,
  (a, b) =>
    a.obra === b.obra &&
    a.confirmando === b.confirmando &&
    a.novos === b.novos &&
    a.selecionada === b.selecionada
);

export default Card;
