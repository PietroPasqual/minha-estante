import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import Modal from "../../components/Modal";
import Capa from "../../components/Capa";
import BotaoQueroComecar from "./BotaoQueroComecar";
import { buscarMidia } from "../../services/midiasService";
import { notasDaComunidade } from "../../services/notasService";
import { obraDaMidia } from "../../lib/vinculoCatalogo";
import { seloDaComunidade } from "../../lib/comunidade";
import { limpar, resumo } from "../../lib/sinopse";
import { emPortugues } from "../../lib/generos";
import { PUB } from "../../lib/publicacao";
import { fmtChap, tipoDe } from "../../lib/helpers";

// ---------- A ficha de uma obra da descoberta ----------
// A lista da semana e a tira das populares mostram capa, título e um
// número. Isso basta para RECONHECER uma obra, e não basta para decidir
// começá-la: quem não conhece o título vê um retângulo e um nome.
//
// Esta é a tela que responde "o que é isso?" sem tirar a pessoa de onde
// ela estava. Ela é de MÍDIA (a linha compartilhada do catálogo), e não
// de obra: fala de coisas que podem não estar na sua estante.
//
// ---------- abrir uma ficha é CONSULTA ----------
// Nada aqui cadastra nada no catálogo compartilhado. Quem escreve em
// `midias` é a Edge Function `catalogo-verificado`, chamada quando alguém
// ESCOLHE uma sugestão no formulário — ver o cabeçalho do
// `midiasService.js`. Olhar não é escolher.
//
// ---------- e ela abre CHEIA, não vazia ----------
// O item da lista já traz título, capa e tipo, e a ficha desenha isso no
// primeiro quadro. A consulta completa o resto (sinopse, gêneros, ano,
// situação) e pode demorar, falhar ou não achar linha nenhuma — e em
// nenhum desses casos a ficha fica inútil: ela continua mostrando o que
// a lista sabia e o botão de adicionar continua funcionando.
const NA_PREVIA = 320;

// ---------- toda nota diz de onde veio ----------
// "Quanto vale?" tem três respostas neste app, e elas não se substituem:
//
//   a comunidade   `notas_da_comunidade`, escala 0–10, piso de três
//                  notas no banco. É a média de quem usa o Estanty.
//   a sua          `obras.rating`, mesma escala. Só existe se a obra
//                  está na sua estante.
//   a externa      o `averageScore` do AniList, convertido para 0–10.
//                  Chega junto com o resultado da BUSCA e não é gravada:
//                  a `midias` não tem coluna para ela (lacuna anotada
//                  desde que o catálogo nasceu, ver `lib/buscaCache.js`).
//                  Por isso ela aparece na ficha de um resultado de busca
//                  e não na de uma obra que veio das listas.
//
// Cada uma sai escrita por extenso, com a fonte e a escala. Um "★ 8.4"
// solto seria três números diferentes com a mesma cara — e a pessoa não
// teria como saber qual deles é sobre ela.
function Notas({ nota, obra, externa }) {
  const daComunidade = seloDaComunidade(nota);
  const minha = obra && obra.rating !== null && obra.rating !== undefined && obra.rating > 0;
  const deFora = externa && Number(externa.valor) > 0 ? externa : null;
  if (!daComunidade && !minha && !deFora) return null;

  return (
    <p className="ficha-notas">
      {daComunidade && (
        // O texto do selo ("★ 7.4 · 12") é o do card da estante, onde não
        // há espaço para mais. Aqui há: a frase inteira diz a escala, a
        // fonte e quanta gente — e é a mesma frase que o card já usava
        // como rótulo acessível, agora à vista.
        <span className="ficha-nota">{daComunidade.descricao}</span>
      )}
      {deFora && (
        <span className="ficha-nota externa">
          Nota {fmtChap(Number(deFora.valor).toFixed(1))} de 10 no {deFora.fonte}
        </span>
      )}
      {minha && <span className="ficha-nota sua">Sua nota: ★ {fmtChap(obra.rating)} de 10</span>}
    </p>
  );
}

export default function FichaMidia() {
  const midia = useStore((s) => s.fichaAberta);
  const fecharFicha = useStore((s) => s.fecharFicha);
  const adicionarDoCatalogo = useStore((s) => s.adicionarDoCatalogo);
  const irParaObra = useStore((s) => s.irParaObra);
  const obras = useStore((s) => s.obras);

  const midiaId = (midia && midia.midia_id) || null;
  // ---------- a ficha que já vem pronta ----------
  // Um resultado da busca no catálogo não tem linha em `midias` — ele é a
  // resposta do AniList, do MangaDex, do TMDB ou da Open Library, e traz
  // sinopse, gêneros, ano e nota consigo (ver `midiaDaSugestao`). Não há
  // o que perguntar ao banco: perguntar por um id que não existe daria
  // "sem descrição" para uma obra que tem uma à vista.
  const prontos = (midia && midia.detalhes) || null;
  // ---------- a chave da consulta, e o "Tentar novamente" ----------
  // O contador entra na chave para o botão de nova tentativa poder pedir
  // a MESMA mídia de novo: sem ele, o efeito não teria por que rodar
  // outra vez.
  const [tentativa, setTentativa] = useState(0);
  const chave = `${midiaId}:${tentativa}`;
  const [resposta, setResposta] = useState(null);
  const [notaBuscada, setNotaBuscada] = useState(null);
  const [inteira, setInteira] = useState(false);

  // A nota que a estante JÁ carregou, quando a obra é sua: reaproveitar o
  // mapa da loja é uma consulta a menos, e é o mesmo número que o card
  // mostra — dois valores diferentes para a mesma obra em duas telas
  // seria pior que nenhum.
  const notaDaLoja = useStore((s) => (midiaId ? s.notasComunidade[midiaId] : undefined));

  useEffect(() => {
    if (!midiaId || prontos) return undefined;
    let vivo = true;
    // O `setResposta` mora DENTRO da promessa de propósito: chamado no
    // corpo do efeito ele seria uma renderização em cascata, e é o que o
    // `react-hooks/set-state-in-effect` cobra. O estado de carregamento
    // é derivado logo abaixo, da chave, e não guardado.
    buscarMidia(midiaId).then(
      (dados) => vivo && setResposta({ chave, dados, falhou: false }),
      () => vivo && setResposta({ chave, dados: null, falhou: true })
    );
    return () => {
      vivo = false;
    };
  }, [midiaId, chave, prontos]);

  useEffect(() => {
    // Já veio com a estante: não pergunta de novo.
    if (!midiaId || notaDaLoja) return undefined;
    let vivo = true;
    notasDaComunidade([midiaId]).then(
      (mapa) => vivo && setNotaBuscada({ midiaId, valor: (mapa && mapa[midiaId]) || null }),
      // Média é enfeite informativo: falhar aqui não pode escrever nada
      // na tela, e muito menos derrubar a ficha.
      () => {}
    );
    return () => {
      vivo = false;
    };
  }, [midiaId, notaDaLoja]);

  const obra = useMemo(() => obraDaMidia(obras, midia), [obras, midia]);

  if (!midia) return null;

  const atual = resposta && resposta.chave === chave ? resposta : null;
  const carregando = Boolean(midiaId) && !prontos && !atual;
  const falhou = Boolean(atual && atual.falhou);
  const d = prontos || (atual && atual.dados) || null;

  // ---------- o que a ficha mostra vem de dois lugares ----------
  // O item da lista é o que já está na tela; a linha do catálogo é o que
  // chegou depois. O item ganha no título e na capa porque é o que a
  // pessoa acabou de tocar — trocá-los debaixo do dedo faria a ficha
  // parecer de outra obra.
  const titulo = midia.titulo || (d && d.titulo) || "";
  const capa = midia.capa_url || (d && d.capa_url) || null;
  const tipo = tipoDe({ tipo: midia.tipo || (d && d.tipo) });

  // ---------- conteúdo adulto não se descreve aqui ----------
  // As duas listas já o excluem no BANCO (`m.adulto is not true`, nas
  // duas funções — ver supabase/em-alta.sql), então esta ficha não
  // deveria receber um. A guarda existe porque a ficha é reutilizável: o
  // dia em que outra tela a abrir com outra fonte, a regra continua de
  // pé sem depender de quem chamou lembrar dela.
  const adulto = Boolean(d && d.adulto);

  // A sinopse é limpa DE NOVO na leitura. Ela já entra limpa (o
  // `catalogo.js` a passa pelo `limpar` antes de vincular), mas quem
  // escreve na `midias` é o NAVEGADOR de quem vinculou — o cabeçalho do
  // `midias.sql` diz isso com todas as letras. Limpar na saída é o que
  // garante que a tela receba texto puro venha a linha de onde vier, e o
  // `limpar` também é o que apaga o `~!spoiler!~` do AniList.
  const sinopse = adulto ? "" : limpar(d && d.sinopse);
  const previa = resumo(sinopse, NA_PREVIA);
  const temMais = sinopse.length > previa.length;

  const generos = adulto || !d ? [] : (d.generos || []).map(emPortugues).filter(Boolean);

  // ---------- só o que foi confirmado entra na linha ----------
  // Em `obras`, `pub_status` tem default e o app trata o desconhecido
  // como "em lançamento". Na `midias` a coluna é nullable: nulo quer
  // dizer que ninguém confirmou, e escrever "Em lançamento" por cima
  // disso seria inventar o dado. O mesmo vale para o ano.
  const situacao = d && PUB[d.pub] ? PUB[d.pub].label : null;
  // O total do CATÁLOGO, e nunca o número do cartão das populares: aquele
  // é a mediana de `last_chapter` entre quem tem a obra — bom para ler,
  // ruim como total oficial (ver `adicionarDoCatalogo`).
  const total = d && Number(d.total) > 0 ? `${fmtChap(d.total)} ${tipo.unidade}` : null;
  const meta = [tipo.label, d && d.ano ? String(d.ano) : null, situacao, total].filter(Boolean);

  // Os outros nomes da obra. Dois bastam para reconhecer: o catálogo
  // guarda até dez (romaji, nativo, sinônimos), e a lista inteira empurra
  // a sinopse para fora da primeira tela.
  const alternativos = (d && d.titulo_alt ? d.titulo_alt : [])
    .filter((t) => t && t.trim() && t.trim().toLowerCase() !== titulo.trim().toLowerCase())
    .slice(0, 2);

  const nota = notaDaLoja || (notaBuscada && notaBuscada.midiaId === midiaId && notaBuscada.valor);

  return (
    <Modal onClose={fecharFicha} className="ficha-midia" rotulo={`Ficha de ${titulo}`}>
      <div className="ficha-topo">
        <Capa url={capa} nome={titulo} className="ficha-capa" />
        <div className="ficha-cabecalho">
          {/* Sem caixa-alta, ao contrário dos outros modais: aqui o `h2`
              é o NOME de uma obra, e "Re:ZERO -Starting Life in Another
              World-" em maiúsculas deixa de ser o nome dela. */}
          <h2 className="display">{titulo}</h2>
          {alternativos.length > 0 && (
            <p className="ficha-alt label-hint">{alternativos.join(" · ")}</p>
          )}
          <p className="ficha-meta mono">{meta.join(" · ")}</p>
          <Notas nota={nota} obra={obra} externa={d && d.nota_externa} />
        </div>
      </div>

      {generos.length > 0 && (
        <p className="ficha-generos">
          {generos.slice(0, 6).map((g) => (
            <span className="ficha-genero" key={g}>
              {g}
            </span>
          ))}
        </p>
      )}

      {adulto ? (
        <p className="ficha-sinopse label-hint">
          Esta obra é marcada como adulta no catálogo, e o Estanty não descreve esse conteúdo na
          descoberta.
        </p>
      ) : (
        sinopse && (
          <>
            {/* `pre-line` porque o `limpar` preserva os parágrafos da
                sinopse, e um texto de catálogo sem quebra vira bloco. */}
            <p className="ficha-sinopse">{inteira ? sinopse : previa}</p>
            {temMais && (
              <button
                type="button"
                className="ficha-mais"
                onClick={() => setInteira((v) => !v)}
                aria-expanded={inteira}
              >
                {inteira ? "Ler menos" : "Ler mais"}
              </button>
            )}
          </>
        )
      )}

      {/* Os três estados que sobram, e cada um com a resposta que cabe.
          "Ainda não temos detalhes" NÃO é o mesmo que "não deu para
          buscar": o primeiro é o catálogo estar incompleto, e não há o
          que tentar de novo; o segundo é a consulta, e aí há. */}
      {carregando && <p className="ficha-estado label-hint">carregando detalhes…</p>}
      {falhou && (
        <p className="ficha-estado label-hint">
          Não foi possível carregar os detalhes.{" "}
          <button type="button" className="ficha-mais" onClick={() => setTentativa((n) => n + 1)}>
            Tentar novamente
          </button>
        </p>
      )}
      {!carregando && !falhou && !adulto && !sinopse && (
        <p className="ficha-estado label-hint">Esta obra ainda não tem descrição no catálogo.</p>
      )}

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={fecharFicha}>
          Fechar
        </button>
        {/* Exatamente o botão das listas — mesma ação, mesmos estados,
            mesmos rótulos. A ficha não tem uma segunda maneira de
            adicionar, e é isso que faz o "já está na estante" responder
            igual nos dois lugares. */}
        <BotaoQueroComecar
          midia={midia}
          obra={obra}
          aoAdicionar={adicionarDoCatalogo}
          aoAbrir={irParaObra}
          className="ficha-add"
        />
      </div>
    </Modal>
  );
}
