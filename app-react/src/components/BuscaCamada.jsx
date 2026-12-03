import { useMemo, useRef } from "react";
import Camada from "./Camada";
import Vazio from "./Vazio";
import { useCampos } from "../store/useCampos";
import { estaArquivada, tagsVisiveis } from "../lib/arquivo";
import { agruparTags } from "../lib/tags";
import { combinaComBusca } from "../lib/filtros";
import { IconBusca, IconEtiqueta } from "./Icons";
import { fmtChap, tipoDe } from "../lib/helpers";
import { capTravado } from "../lib/releitura";
import "./busca-camada.css";

// Quantas obras a folha mostra com ação própria. Três cabem acima do
// teclado num telefone de 568px; mais que isso é a estante, e o "Ver na
// estante" continua lá para ela.
const NA_FOLHA = 3;

// ---------- A busca como destino ----------
// No celular ela era um `<input>` no meio de uma barra de seis
// controles: alvo estreito, teclado subindo por cima da própria barra, e
// o resultado aparecendo atrás de tudo. Aqui ela é uma camada: campo
// grande no TOPO da folha, entradas rápidas embaixo, e a estante já
// filtrando por baixo enquanto se digita.
//
// ---------- por que o campo fica no topo da folha ----------
// Porque é o único lugar em que o teclado virtual não o cobre. A folha
// sobe de baixo e o teclado sobe por cima dela; com o campo no rodapé,
// digitar empurraria justamente o que se está escrevendo para fora da
// tela. Com ele no topo, o pior caso é a lista de entradas rápidas ficar
// escondida — e ela é atalho, não caminho.
//
// ---------- e por que NÃO existe uma tela "Descobrir" ----------
// A referência tem uma, com "Pesquisas principais" já preenchidas antes
// de digitar. Aqui não há de onde tirar isso: o app não guarda histórico
// de busca nem tem ranking de termos. Inventar uma lista sem dado por
// trás é criar destino vazio, que é o que este redesenho não faz.
//
// O que existe de verdade são as TAGS da própria pessoa — e a busca já
// entende `#tag` (ver `lib/filtros.js`). Então as entradas rápidas são
// as tags mais usadas da estante dela, que é dado real e atalho de
// verdade.
export default function BuscaCamada({ onFechar }) {
  const {
    busca,
    setBusca,
    irParaCatalogo,
    obras: acervo,
    mostrarArquivadas,
    mudarCap,
    irParaObra,
  } = useCampos(
    "busca",
    "setBusca",
    "irParaCatalogo",
    "obras",
    "mostrarArquivadas",
    "mudarCap",
    "irParaObra"
  );
  const obras = useMemo(
    () => acervo.filter((obra) => estaArquivada(obra) === mostrarArquivadas),
    [acervo, mostrarArquivadas]
  );
  const campo = useRef(null);

  // As seis tags mais usadas, por contagem. Seis porque cabem em duas
  // linhas num telefone de 320px sem virar uma parede de chips. "Drama" e
  // "drama" contam juntas: é a mesma tag (lib/tags.js), e separadas elas
  // gastavam dois dos seis lugares com metade do número cada.
  const tags = useMemo(
    () =>
      agruparTags(obras.map(tagsVisiveis))
        .sort((a, b) => b.n - a.n)
        .slice(0, 6),
    [obras]
  );

  // Respeita a escolha entre estante e arquivo, sem aplicar aba nem tipo: aqui
  // a pergunta é "existe isso na minha estante?", e não "isso passa nos
  // filtros que estão ligados". Misturar as duas faria o número dizer
  // zero para uma obra que existe e está numa aba fechada.
  const encontradas = useMemo(() => {
    if (!busca.trim()) return null;
    return obras.filter((obra) => combinaComBusca(obra, busca));
  }, [obras, busca]);
  const achadas = encontradas && encontradas.length;

  // Fecha a camada e leva o termo para a busca do catálogo, na seção "Em
  // alta". A ordem importa: o `irParaCatalogo` troca de seção, e fechar
  // depois deixaria a folha por cima de uma tela que já mudou.
  const irAoCatalogo = () => {
    const termo = busca.trim();
    onFechar();
    irParaCatalogo(termo);
  };

  return (
    <Camada onFechar={onFechar} rotulo="Buscar na estante" className="camada-busca">
      <div className="busca-camada-campo">
        <IconBusca aria-hidden="true" />
        <input
          ref={campo}
          type="search"
          className="busca-camada-input"
          placeholder="Nome, #tag ou pasta…"
          // O nome do CAMPO não repete o nome da folha: os dois eram
          // "Buscar na estante", e um `getByLabelText` (ou um comando de
          // voz) achava dois elementos com o mesmo nome. A folha diz
          // ONDE se está; o campo diz o que ele aceita.
          aria-label="Buscar por nome, tag ou pasta"
          autoComplete="off"
          // Aqui o foco automático é o certo mesmo no celular, e é a
          // exceção que o `focoAutomatico()` do `lib/media.js` descreve:
          // a pessoa TOCOU na lupa, ou seja, pediu para digitar. O
          // teclado subindo é o que ela espera, e não uma surpresa.
          autoFocus
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onFechar()}
        />
      </div>

      {busca.trim() ? (
        <div className="busca-camada-resumo">
          <p className="mono">
            {achadas === 1 ? "1 obra encontrada" : `${achadas} obras encontradas`}
          </p>
          {achadas === 0 ? (
            // ---------- não achar aqui deixou de ser um beco ----------
            // Esta busca procura nas SUAS obras, e a resposta mais provável
            // para "não tenho essa" é "então quero conhecer". O próximo
            // passo passou a ser o catálogo: "Limpar a busca" desfazia o
            // caminho, e desfazer só é o melhor passo quando não há
            // nenhum outro — agora há. (Apagar continua a um toque, no ×
            // do próprio campo, que é nativo do `type="search"`.)
            <Vazio
              titulo="Nada com esse nome na sua estante"
              linha="A busca lê o nome da obra, o nome da pasta e as #tags."
              acao={{ rotulo: `Buscar “${busca.trim()}” no catálogo`, onClick: irAoCatalogo }}
            />
          ) : (
            <>
              {/* ---------- a obra achada, com o +1 ali mesmo ----------
                  Avançar um capítulo pela lupa eram cinco toques: lupa,
                  digitar, "Ver na estante", achar o card, "+". Aqui são
                  dois. O nome abre a obra; o "+1" é o mesmo `mudarCap`
                  do card, com a mesma trava de obra finalizada. */}
              <ul className="busca-camada-lista">
                {encontradas.slice(0, NA_FOLHA).map((obra) => {
                  const t = tipoDe(obra);
                  return (
                    <li key={obra.id} className="busca-camada-item">
                      <button
                        type="button"
                        className="busca-camada-nome"
                        onClick={() => {
                          onFechar();
                          irParaObra(obra);
                        }}
                      >
                        <span className="busca-camada-titulo-obra">{obra.name}</span>
                        <span className="mono">
                          {t.unidade} {fmtChap(obra.chapter)}
                          {obra.last_chapter ? ` / ${fmtChap(obra.last_chapter)}` : ""}
                        </span>
                      </button>
                      {!capTravado(obra) && (
                        <button
                          type="button"
                          className="busca-camada-mais"
                          aria-label={`Mais um ${t.unidadeLonga.toLowerCase()} em ${obra.name}`}
                          onClick={() => mudarCap(obra.id, 1)}
                        >
                          +1
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <button type="button" className="busca-camada-ver" onClick={onFechar}>
                Ver na estante
              </button>
              {/* ---------- o atalho vale mesmo COM resultados ----------
                  Achar duas obras na estante não quer dizer que era uma
                  delas que a pessoa procurava: o nome pode ser de uma
                  sequência, de uma adaptação ou de uma obra parecida. Aqui
                  ele é o caminho secundário — no vazio acima, é o
                  principal. */}
              <button type="button" className="busca-camada-catalogo" onClick={irAoCatalogo}>
                Buscar “{busca.trim()}” no catálogo
              </button>
            </>
          )}
        </div>
      ) : (
        tags.length > 0 && (
          <div className="busca-camada-atalhos">
            <p className="busca-camada-titulo">Suas tags mais usadas</p>
            <div className="busca-camada-tags">
              {tags.map(({ tag, n }) => (
                <button
                  type="button"
                  key={tag}
                  className="tagchip"
                  onClick={() => {
                    setBusca(`#${tag}`);
                    campo.current?.focus();
                  }}
                >
                  <IconEtiqueta />
                  {/* ---------- o nome e a contagem na mesma linha de texto ----------
                      O `.tagchip` é inline-flex: solto nele, o `<span>` da
                      contagem vira item de flex à parte. O espaço do JSX
                      antes dele some (sobra na borda do texto, e borda de
                      linha não guarda espaço) e o número é centrado pela
                      caixa da fonte mono, não pela linha de base do nome:
                      saía "seinen⁵", colado e meio de expoente. Dentro do
                      mesmo `<span>`, nome, espaço e número dividem a linha. */}
                  <span>
                    {tag} <span className="mono">{n}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      )}
    </Camada>
  );
}
