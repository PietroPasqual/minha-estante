import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../../store/useStore";
import { suportaNotificacao } from "../../../lib/notificacao";
import { IconSair } from "../../../components/Icons";
import Vazio from "../../../components/Vazio";
import BuscaConfig from "./BuscaConfig";
import LinhaConfig from "./LinhaConfig";
import { CATEGORIAS, resumoDaCategoria, tituloDoPainel } from "./categorias";
import { useTema } from "../../../hooks/useTema";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { semCapa } from "../../../lib/capas";
import { calcularStats } from "../../../lib/conquistas";
import { insigniasEmUso } from "../../../lib/insignias";
import { buscarTermos } from "./termos";

// ---------- O índice de Configurações ----------
// A organização da tela de Configurações do X: busca no topo, uma lista
// de categorias com título e descrição, e a saída no fim. Só a
// organização — o visual é o do Estanty.
//
// ---------- onde ficou o "Sair da conta" ----------
// No fim do índice, e em NENHUM painel. Como no X, sair fica sempre a
// um toque de quem abriu Configurações — que é a única porta de saída
// do app desde que o cabeçalho perdeu a dele (ver
// `sair-uma-porta.test.jsx`, que exige exatamente uma por tela). Ficar
// também dentro de "Sua conta" seria a segunda porta na mesma tela, e
// um "Sair" vermelho colado num "Salvar" é o vizinho errado num
// formulário. O `ApagarContaCard` ficou no fim de "Sua conta", dois
// toques abaixo daqui — mais fundo do que estava, que é a direção certa
// para a única ação irreversível da tela.
//
// ---------- o foco volta para a linha de onde a pessoa saiu ----------
// Ao fechar um painel, este índice monta de novo, e o foco ficaria no
// `body`: quem navega por teclado teria de tabular seis linhas para
// chegar onde estava. A `ConfiguracoesTab` lembra qual painel abriu, e
// a linha dele recebe o foco na montagem.
const comResumo = (r) => (r ? { estado: r.texto, alerta: !!r.alerta } : {});

export default function IndiceConfig({ aoAbrir, focarLinha, ativo = null }) {
  const sairDaConta = useStore((s) => s.sairDaConta);
  const saindo = useStore((s) => s.saindo);
  const [busca, setBusca] = useState("");
  const perfil = useStore((s) => s.perfil);
  const leituras = useStore((s) => s.leituras);
  const capasQuebradas = useStore((s) => s.capasQuebradas);
  const obras = useObrasAtivas();
  const { preferencia: tema } = useTema();
  // As mesmas contas dos cartões (CapasCard, InsigniasCard), para o
  // resumo nunca dizer um número que o painel desmente ao abrir.
  const capasFaltando = useMemo(
    () => semCapa(obras, capasQuebradas || {}).length,
    [obras, capasQuebradas]
  );
  const insignias = useMemo(
    () => insigniasEmUso(perfil?.insignias, calcularStats(obras, { leituras })).length,
    [perfil?.insignias, obras, leituras]
  );
  const lista = useRef(null);

  useEffect(() => {
    if (!focarLinha) return;
    lista.current?.querySelector(`[data-painel="${focarLinha}"]`)?.focus();
  }, [focarLinha]);

  // A linha de Notificações some quando não há o que notificar: o
  // `AvisosCard` já se esconde nesse caso, e um painel que abre vazio é
  // pior do que uma categoria a menos.
  const categorias = CATEGORIAS.filter((c) => c.painel !== "notificacoes" || suportaNotificacao());
  const resultados = busca.trim()
    ? buscarTermos(
        busca,
        categorias.map((c) => c.painel)
      )
    : null;

  return (
    <div className="config-indice">
      <BuscaConfig valor={busca} onChange={setBusca} />

      {resultados ? (
        resultados.length ? (
          // O resultado é a mesma linha do índice, com o campo por título
          // e o painel por descrição: a pessoa lê "Trocar a senha — em
          // Segurança" e sabe para onde o toque leva.
          <ul className="config-lista" aria-label="Resultados da busca">
            {resultados.map((r) => (
              <li key={`${r.painel}:${r.campo}`}>
                <LinhaConfig
                  titulo={r.rotulo}
                  descricao={`em ${tituloDoPainel(r.painel)}`}
                  onClick={() => aoAbrir(r.painel, r.campo)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <Vazio
            titulo="Nada com esse nome."
            linha="Tente outra palavra, ou abra uma das categorias."
            acao={{ rotulo: "Limpar a busca", onClick: () => setBusca("") }}
          />
        )
      ) : (
        <ul className="config-lista" ref={lista} aria-label="Categorias">
          {categorias.map((c) => (
            <li key={c.painel}>
              <LinhaConfig
                icone={c.icone}
                titulo={c.titulo}
                descricao={c.descricao}
                {...comResumo(
                  resumoDaCategoria(c.painel, { perfil, tema, insignias, capasFaltando })
                )}
                painel={c.painel}
                ativa={c.painel === ativo}
                onClick={() => aoAbrir(c.painel)}
              />
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="btn-sair-perfil" onClick={sairDaConta} disabled={saindo}>
        <IconSair /> {saindo ? "Saindo…" : "Sair da conta"}
      </button>
    </div>
  );
}
