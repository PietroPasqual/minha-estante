import { useEffect, useState } from "react";
import Capa from "../../components/Capa";
import Modulo from "./Modulo";
import * as social from "../../services/socialService";
import { diaPorExtenso } from "../../lib/diario";
import { maiorMaratona, obrasDoDia } from "../../lib/maratona";
import { estaOculto } from "./modulos";

// Quantas obras cabem na linha antes de ela virar uma lista. Um dia de
// maratona raramente tem mais que isso; quando tem, o resto vira "+3".
const CAPAS = 5;

// ---------- A maior maratona ----------
// O dia em que a pessoa mais leu, com o número e as obras daquele dia.
//
// ---------- quem conta é o banco, dos dois lados ----------
// A `estatisticas_publicas` responde tanto para quem visita quanto para
// o dono (a `pode_ver_estante` devolve verdadeiro para você mesmo), e
// isso é decisão: o app só guarda os últimos seis meses de `leituras`
// (ver `leiturasRecentes`), então uma conta local mostraria ao dono um
// número MENOR do que o perfil dele mostra aos outros. O mesmo dado com
// dois valores na mesma tela é pior do que esperar meio segundo.
//
// O `lib/maratona.js` entra quando a função não existe no banco — antes
// da migração —, e aí a tela diz de quanto tempo está falando.
//
// ---------- as obras do dia só o dono vê ----------
// A RPC devolve o dia e o total, e mais nada: `leituras` é histórico
// privado. Quem visita lê "312 capítulos em 4 de janeiro"; QUAIS obras
// foram, só quem leu — e por isso a lista sai de `leituras`, que só o
// dono tem na mão.
export default function MaratonaCard({ dono, obras, leituras, ordem }) {
  // ---------- a resposta carrega DE QUEM ela é ----------
  // Mesmo desenho do `listas` do PerfilAmigo, e pelo mesmo motivo:
  // trocar de perfil sem zerar o estado deixaria o número de Ana piscar
  // no perfil de Bruno até a resposta nova chegar. Zerar num `setState`
  // dentro do efeito resolveria e custaria um desenho a mais em toda
  // troca — o carimbo não custa nenhum.
  const [resposta, setResposta] = useState(null);
  const oculto = estaOculto(ordem, "maratona");

  useEffect(() => {
    if (!dono || oculto) return;
    let vivo = true;
    social
      .estatisticasDe(dono)
      .then((r) => vivo && setResposta({ de: dono, numeros: r }))
      // Falhar em silêncio: não conseguir o número não pode derrubar o
      // perfil, que é o que a pessoa veio ver. O bloco some, como sumia
      // antes deste recurso.
      .catch(() => vivo && setResposta({ de: dono, numeros: null }));
    return () => {
      vivo = false;
    };
  }, [dono, oculto]);

  if (oculto) return null;

  const respondeu = !!resposta && resposta.de === dono;
  const doBanco = respondeu ? resposta.numeros : null;

  // A queda só vale enquanto a resposta não veio OU o banco não tem a
  // função. Nunca por cima de uma resposta boa — o número do banco é o
  // mesmo que os outros veem, e é ele que manda.
  const local = respondeu && !doBanco ? maiorMaratona(leituras) : null;
  const total = doBanco ? doBanco.maiorMaratona : local && local.total;
  const dia = doBanco ? doBanco.maiorMaratonaDia : local && local.dia;

  if (!dia || !total) return null;

  const itens = obrasDoDia(leituras, obras, dia);
  const mostrar = itens.slice(0, CAPAS);
  const resto = itens.length - mostrar.length;

  return (
    <Modulo id="maratona" alca="Maratona" alcaAlt titulo="Maior maratona">
      <p className="maratona-numero display">
        {total}
        {/* A unidade não é "capítulos": a maratona soma capítulo de
            mangá, episódio de anime e minuto de filme, porque a pergunta
            é "quanto você leu naquele dia" e não "de que tipo". Chamar
            tudo de capítulo mentiria para quem maratonou uma série.
            É a mesma razão do `totalLidoDeTipos` no helpers.js, que
            separa por unidade em vez de somar tudo com um nome só. */}
        <span className="maratona-unidade"> em um dia</span>
      </p>
      <p className="maratona-dia">{diaPorExtenso(dia)}</p>

      {local && (
        // Dizer de que janela se está falando, em vez de deixar o número
        // passar por "de sempre". Só aparece antes da migração.
        <p className="label-hint">Contando os últimos seis meses, que é o que este aparelho tem.</p>
      )}

      {mostrar.length > 0 && (
        <ul className="maratona-obras">
          {mostrar.map(({ obra, total: n }) => (
            <li key={obra.id}>
              <Capa url={obra.cover_url} nome={obra.name} />
              <span className="maratona-obra-nome">{obra.name}</span>
              <span className="maratona-obra-total mono">{n}</span>
            </li>
          ))}
          {resto > 0 && (
            <li className="maratona-resto">
              <span aria-hidden="true">+{resto}</span>
              <span className="sr-only">
                e mais {resto} {resto === 1 ? "obra" : "obras"} naquele dia
              </span>
            </li>
          )}
        </ul>
      )}
    </Modulo>
  );
}
