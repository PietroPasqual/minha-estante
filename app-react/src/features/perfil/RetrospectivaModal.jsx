import { useEffect, useMemo, useRef, useState } from "react";
import Modal from "../../components/Modal";
import Avatar from "../../components/Avatar";
import Capa from "../../components/Capa";
import { useCampos } from "../../store/useCampos";
import { useEstatisticas } from "../../hooks/useEstatisticas";
import { molduraEmUso } from "../../lib/molduras";
import { calcularStats } from "../../lib/conquistas";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import { calcularRetrospectiva, inicioDoAno } from "../../lib/retrospectiva";
import {
  ALTURA,
  LARGURA,
  carregarImagem,
  desenharCartao,
  paraArquivo,
} from "../../lib/cartaoRetrospectiva";
import * as statsService from "../../services/statsService";
import "./perfil.css";

// ---------- A retrospectiva do ano, uma tela de cada vez ----------
// Abre pelo botão do perfil (`Perfil.jsx`) e mostra o ano da pessoa em
// telas curtas: um número grande, uma frase, e o que couber embaixo.
// A conta inteira mora em `lib/retrospectiva.js`; aqui só se desenha o
// que ela devolveu e se anda para frente e para trás.
//
// ---------- por que ela é `lazy()` ----------
// É uma tela que a maioria abre uma ou duas vezes por ano, e ela carrega
// junto o desenho do cartão (`lib/cartaoRetrospectiva.js`) e as contas
// de conquista, maratona e streak. Nada disso pode pesar no primeiro
// carregamento de quem só quer marcar um capítulo — o `App.jsx` a monta
// por `lazy`, e o orçamento de bytes fica onde estava.
//
// ---------- as leituras vêm do banco, não da loja ----------
// A loja guarda os últimos seis meses (`leiturasRecentes`), e uma
// retrospectiva feita com seis meses seria uma meia-retrospectiva sem
// dizer que é. O `leiturasDesde` busca de 1º de janeiro do ano pedido
// até hoje — o ano inteiro, mais o que veio depois dele, que a conta usa
// para reconstruir o nível de então.
//
// ---------- e o ano é o LOCAL ----------
// Igual ao resto do app: quem leu à meia-noite e dez de 31 de dezembro
// leu naquele ano, no fuso do aparelho dele. Quem cuida disso é a
// `lib/retrospectiva.js`; aqui só se passa o número.

/** O que cada tela precisa dizer, montado a partir do que a conta deu. */
function montarTelas(dados, nome) {
  const telas = [
    {
      id: "abertura",
      acima: "Retrospectiva",
      grande: String(dados.ano),
      frase: dados.vazio ? "Um ano sem leituras registradas." : `O seu ano em leituras, ${nome}.`,
      abaixo: dados.vazio ? "O próximo começa na primeira página." : null,
    },
  ];
  if (dados.vazio) return telas;

  const principal = dados.porTipo[0];
  if (principal)
    telas.push({
      id: "leitura",
      acima: "Você leu",
      grande: principal.total,
      frase: `${principal.unidade} de ${principal.label}`,
      // Os outros tipos entram como linha, e não como tela: quem lê
      // mangá e assiste anime não quer oito telas de número.
      lista: dados.porTipo.slice(1).map((t) => ({
        chave: t.tipo,
        texto: `${t.total} ${t.unidade} de ${t.label}`,
      })),
    });

  if (dados.finalizadas.length)
    telas.push({
      id: "terminadas",
      acima: "Você terminou",
      grande: dados.finalizadas.length,
      frase: dados.finalizadas.length === 1 ? "obra" : "obras",
      abaixo: dados.iniciadas.length
        ? `E começou ${dados.iniciadas.length} ${dados.iniciadas.length === 1 ? "obra" : "obras"}.`
        : null,
      capas: dados.finalizadas.slice(0, 8),
    });
  else if (dados.iniciadas.length)
    telas.push({
      id: "comecadas",
      acima: "Você começou",
      grande: dados.iniciadas.length,
      frase: dados.iniciadas.length === 1 ? "obra" : "obras",
      capas: dados.iniciadas.slice(0, 8),
    });

  if (dados.maratona.total > 0)
    telas.push({
      id: "maratona",
      acima: "O maior dia",
      grande: dados.maratona.total,
      frase: `num dia só — ${dados.diaDaMaratona}`,
      // `obras` são pares `{ obra, total }` (ver `lib/retrospectiva.js`).
      lista: dados.maratona.obras.map(({ obra, total }) => ({
        chave: obra.id,
        texto: `${obra.name} — ${total}`,
      })),
    });

  if (dados.melhorSequencia > 0)
    telas.push({
      id: "sequencia",
      acima: "A maior sequência",
      grande: dados.melhorSequencia,
      frase: dados.melhorSequencia === 1 ? "dia seguido lendo" : "dias seguidos lendo",
    });

  if (dados.mesMaisAtivo)
    telas.push({
      id: "mes",
      acima: "O mês mais cheio",
      grande: dados.mesMaisAtivo.nome,
      frase: "foi quando você mais leu",
    });

  if (dados.maisFrequente)
    telas.push({
      id: "genero",
      acima: dados.maisFrequente.tipo === "genero" ? "O gênero do ano" : "A tag do ano",
      grande: dados.maisFrequente.nome,
      frase: `em ${dados.maisFrequente.n} ${dados.maisFrequente.n === 1 ? "obra" : "obras"}`,
    });

  if (dados.notaMedia)
    telas.push({
      id: "nota",
      acima: "A sua média",
      grande: dados.notaMedia.media.toFixed(1).replace(".", ","),
      frase: `nas ${dados.notaMedia.n} que você avaliou`,
    });

  if (dados.conquistasDoAno.length)
    telas.push({
      id: "conquistas",
      acima: "Você desbloqueou",
      grande: dados.conquistasDoAno.length,
      frase: dados.conquistasDoAno.length === 1 ? "conquista nova" : "conquistas novas",
      lista: dados.conquistasDoAno.map((c) => ({ chave: c.id, texto: `${c.emo} ${c.nome}` })),
      // ---------- e a ressalva, escrita na tela ----------
      // O app não guarda QUANDO cada conquista foi ganha; o que a conta
      // faz é refazer a estante de 1º de janeiro e comparar. Dizer isso
      // custa uma linha e evita a pergunta "ganhei essa em 2023".
      nota: "Reconstruído a partir da estante — algumas podem ser de antes.",
    });

  if (dados.nivel)
    telas.push({
      id: "nivel",
      acima: "O ano terminou no",
      grande: `nível ${dados.nivel.fim.nivel}`,
      frase:
        dados.nivel.fim.nivel > dados.nivel.inicio.nivel
          ? `Começou no nível ${dados.nivel.inicio.nivel}.`
          : "O mesmo nível do começo do ano.",
    });

  telas.push({
    id: "fim",
    acima: "Foi isso",
    grande: String(dados.ano),
    frase: "Obrigado por registrar o que você lê.",
  });
  return telas;
}

/** O PNG vira download quando o aparelho não sabe compartilhar arquivo. */
function baixar(arquivo) {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar na hora corta o download em alguns navegadores; um quadro de
  // folga basta, e não deixa o blob preso na memória.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** @param {{ ano: number }} props */
export default function RetrospectivaModal({ ano }) {
  const { obras, perfil, user, leituras, mostrarToast, fecharRetrospectiva, moldurasCedidas } =
    useCampos(
      "obras",
      "perfil",
      "user",
      "leituras",
      "mostrarToast",
      "fecharRetrospectiva",
      "moldurasCedidas"
    );
  const { numeros } = useEstatisticas(user && user.id);

  // ---------- a resposta carrega DE QUE ANO ela é ----------
  // Mesmo carimbo do `MaratonaCard` e do `DepoimentosCard`: trocar de ano
  // com a busca no ar não pode pintar 2025 com as leituras de 2024. Aqui
  // o `App.jsx` remonta o modal a cada ano (`key`), mas o carimbo fica —
  // ele não depende de quem monta.
  const [resposta, setResposta] = useState(/** @type {any} */ (null));
  const [erro, setErro] = useState(false);
  const [i, setI] = useState(0);
  const [gerando, setGerando] = useState(false);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // Sem zerar `resposta` aqui: quem separa um ano do outro é o carimbo
  // (`resposta.de`), que o `dados` confere — e um `setState` no corpo do
  // efeito custaria um desenho a mais em toda abertura.
  useEffect(() => {
    let atual = true;
    statsService
      .leiturasDesde(inicioDoAno(ano))
      .then((linhas) => atual && setResposta({ de: ano, linhas }))
      .catch(() => atual && setErro(true));
    return () => {
      atual = false;
    };
  }, [ano]);

  const dados = useMemo(() => {
    if (!resposta || resposta.de !== ano) return null;
    return calcularRetrospectiva({
      ano,
      obras,
      leituras: resposta.linhas,
      totaisAgora: (numeros && numeros.totais) || null,
    });
  }, [resposta, ano, obras, numeros]);

  const nome =
    (user && user.user_metadata && user.user_metadata.display_name) ||
    (perfil && perfil.username) ||
    "Leitor";

  const telas = useMemo(() => (dados ? montarTelas(dados, nome) : []), [dados, nome]);
  // A conta pode encolher entre um desenho e outro (a loja de obras
  // muda); o índice nunca aponta para fora.
  const indice = Math.min(i, Math.max(0, telas.length - 1));
  const tela = telas[indice] || null;

  const compartilhar = async () => {
    if (!dados || gerando) return;
    setGerando(true);
    try {
      // As fontes são as do app (Anton e Archivo). Sem esperar por elas o
      // canvas pinta com a fonte de recuo, e o cartão sai com outra cara.
      if (typeof document !== "undefined" && document.fonts && document.fonts.ready)
        await document.fonts.ready;
      const [avatar, ...capas] = await Promise.all([
        carregarImagem(perfil && perfil.avatar_url),
        ...dados.finalizadas.slice(0, 4).map((o) => carregarImagem(o.cover_url)),
      ]);
      const canvas = document.createElement("canvas");
      canvas.width = LARGURA;
      canvas.height = ALTURA;
      const ctx = canvas.getContext && canvas.getContext("2d");
      if (!ctx) throw new Error("sem canvas");
      desenharCartao(ctx, {
        dados,
        nome,
        corId: perfil && perfil.cor_destaque,
        avatar,
        capas,
      });
      const arquivo = await paraArquivo(canvas, `retrospectiva-${ano}.png`);
      if (!arquivo) throw new Error("sem arquivo");
      // `canShare` com o arquivo na mão é a única pergunta que vale:
      // existe aparelho com `share` que recusa arquivo, e ele cairia no
      // erro em vez de baixar.
      const n = typeof navigator === "undefined" ? null : navigator;
      if (n && n.share && n.canShare && n.canShare({ files: [arquivo] })) {
        await n.share({ files: [arquivo], title: `Retrospectiva ${ano}` });
      } else {
        baixar(arquivo);
      }
    } catch (e) {
      // Cancelar o menu de compartilhar levanta `AbortError` — isso é a
      // pessoa desistindo, e não um erro para avisar.
      if (!e || e.name !== "AbortError") mostrarToast("Não foi possível gerar a imagem.");
    } finally {
      if (vivo.current) setGerando(false);
    }
  };

  // ---------- teclado ----------
  // Setas andam; o Esc e o Tab são do `Modal`. O ouvinte fica no NÓ DO
  // DIÁLOGO, e não no `window`: com outro modal por cima, as setas são
  // dele. Um `onKeyDown` no JSX não bastaria — o `Modal` põe o foco na
  // própria caixa quando não há nada focável dentro, e a tecla apertada
  // ali nunca entraria nesta árvore.
  const caixa = useRef(null);
  const quantas = telas.length;
  useEffect(() => {
    const no = caixa.current && caixa.current.closest(".modal");
    if (!no || quantas < 2) return;
    const aoTeclar = (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setI((v) => Math.min(v + 1, quantas - 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setI((v) => Math.max(v - 1, 0));
      }
    };
    no.addEventListener("keydown", aoTeclar);
    return () => no.removeEventListener("keydown", aoTeclar);
  }, [quantas]);

  const stats = useMemo(() => calcularStats(obras, { leituras }), [obras, leituras]);
  const acento = perfil && perfil.cor_destaque;

  // ---------- a cor precisa ser declarada AQUI ----------
  // O modal não é filho da `.perfil-page`: ele nasce na raiz do `App`,
  // fora da árvore que declara `tem-acento`. Sem esta linha o cartão
  // inteiro sairia no vermelho do app — e a retrospectiva é justamente
  // a tela em que a cor da pessoa mais aparece. Mesma regra de toda
  // superfície que pertence a alguém: ela diz de quem é.
  const destaque = estiloDeAcento(acento);

  return (
    <Modal onClose={fecharRetrospectiva} className="retro-modal" rotulo={`Retrospectiva de ${ano}`}>
      <div className={`retro ${classeDeAcento(acento)}`} style={destaque} ref={caixa}>
        {/* ---------- o topo é a pessoa ----------
            Banner, avatar com a moldura em uso e a cor dela: é a mesma
            identidade do perfil, porque a retrospectiva é DELA. Sem
            banner, a faixa fica no acento — nunca um buraco cinza. */}
        <div
          className={`retro-topo ${perfil && perfil.banner_url ? "com-foto" : ""}`}
          style={
            perfil && perfil.banner_url
              ? { backgroundImage: `url(${perfil.banner_url})` }
              : undefined
          }
        >
          {/* A alça torta do `.perfil-handle`, e não um título dentro da
              faixa: é assim que TODO bloco deste app diz o que é. */}
          <span className="retro-selo">Retrospectiva {ano}</span>
          <Avatar
            classe="retro-avatar"
            url={perfil && perfil.avatar_url}
            nome={nome}
            moldura={molduraEmUso(perfil && perfil.moldura, stats, leituras, moldurasCedidas)}
            corMoldura={perfil && perfil.moldura_cor}
            cor={acento}
          />
        </div>

        {erro && (
          <p className="retro-aviso" role="alert">
            Não foi possível buscar as suas leituras de {ano}. Tente de novo daqui a pouco.
          </p>
        )}

        {!erro && !dados && (
          <p className="retro-aviso" aria-live="polite">
            Montando a sua retrospectiva…
          </p>
        )}

        {tela && (
          <>
            <div className="retro-tela" key={tela.id}>
              <p className="retro-acima">{tela.acima}</p>
              <p className="retro-grande display">{tela.grande}</p>
              <p className="retro-frase">{tela.frase}</p>
              {tela.abaixo && <p className="retro-abaixo">{tela.abaixo}</p>}

              {tela.lista && tela.lista.length > 0 && (
                <ul className="retro-lista">
                  {tela.lista.map((item) => (
                    <li key={item.chave}>{item.texto}</li>
                  ))}
                </ul>
              )}

              {tela.capas && tela.capas.length > 0 && (
                <ul className="retro-capas">
                  {tela.capas.map((o) => (
                    <li key={o.id}>
                      <Capa url={o.cover_url} nome={o.name} tipo={o.tipo} />
                    </li>
                  ))}
                </ul>
              )}

              {tela.nota && <p className="retro-nota">{tela.nota}</p>}
            </div>

            {/* ---------- onde a pessoa está ----------
                A mesma peça do nível do perfil: rótulo à esquerda,
                contagem à direita e a `.progress` da folha base embaixo.
                Desenhar pontinhos próprios seria uma segunda barra de
                progresso no mesmo app. A barra é decoração para quem
                lê com leitor de tela; quem fala é o rótulo. */}
            <div className="retro-passo">
              <div className="retro-passo-topo">
                <span className="retro-passo-rotulo" aria-live="polite">
                  Tela {indice + 1} de {telas.length}
                </span>
                <span className="retro-passo-conta mono" aria-hidden="true">
                  {indice + 1}/{telas.length}
                </span>
              </div>
              <div className="progress" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round(((indice + 1) / telas.length) * 100)}%` }}
                />
              </div>
            </div>

            <div className="retro-acoes">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setI(Math.max(indice - 1, 0))}
                disabled={indice === 0}
              >
                Anterior
              </button>
              {indice < telas.length - 1 ? (
                <button type="button" className="btn-primary" onClick={() => setI(indice + 1)}>
                  Próximo
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={compartilhar}
                  disabled={gerando}
                >
                  {gerando ? "Gerando…" : "Compartilhar"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
