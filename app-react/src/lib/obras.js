// ---------- Trocar uma obra dentro da lista, sem recriar as outras ----------
//
// POR QUE ISTO EXISTE
// A memoização do Card depende de uma propriedade que, até aqui, não era
// um mecanismo — era uma disciplina. Dezesseis lugares do store faziam,
// na mão:
//
//     obras.map((o) => (o.id === id ? { ...o, campo } : o))
//
// Está certo: só a obra alterada vira objeto novo, e as outras saem com
// a MESMA referência, que é o que faz `memo()` pular o redesenho.
//
// O problema é que nada garantia isso. Bastava alguém escrever
// `obras.map((o) => ({ ...o }))` — que parece igual e é inofensivo à
// primeira vista — para todos os cards da estante voltarem a redesenhar
// a cada toque. E o teste que protege a propriedade
// (`lib/referencias.test.js`) cobre TRÊS dos dezesseis caminhos: mudar
// capítulo, favoritar e mudar status. Os outros treze não tinham rede.
//
// Aqui a propriedade vira função pura, com teste próprio. O store passa
// a chamar isto em vez de repetir o `.map()`, e quem escrever o
// caminho dezessete ganha o comportamento de graça.
//
// GANHO EXTRA: a lista inteira também mantém a referência quando nada
// muda. O `.map()` devolvia um array novo mesmo quando nenhuma obra
// tinha mudado — o que fazia todo `useMemo([obras])` (a lista filtrada,
// o agrupamento em pastas) recalcular à toa.

// Uma mudança é "nada" quando todo campo dela já vale o que vale.
// Comparação rasa de propósito: `releituras` e `tags` são arrays novos a
// cada chamada e PRECISAM contar como mudança — recomparar item a item
// diria "igual" e a tela não atualizaria.
function mudaAlgo(obra, mudanca) {
  for (const k in mudanca) {
    if (obra[k] !== mudanca[k]) return true;
  }
  return false;
}

// ---------- Uma obra entrando na lista, uma vez só ----------
// `inserirObra(obras, nova)` põe a obra na frente; se o id já estiver
// lá, TROCA no lugar em vez de acrescentar.
//
// Existe por causa de uma corrida real, fotografada pelo dono: ele
// adicionou uma série e a estante ficou com dois cartões idênticos.
// Dois caminhos inserem a mesma obra —
//
//   1. `salvarObra` espera o `criarObra` devolver o id real;
//   2. o Postgres confirma e o Realtime avisa o aparelho, INCLUSIVE o
//      que acabou de gravar.
//
// Quando o aviso chega antes da resposta, o guarda do
// `useRealtimeObras` procura o id na lista, não acha (a promessa ainda
// não voltou) e insere. Aí a promessa resolve e faz `[nova, ...obras]`
// por cima. As duas cópias têm o MESMO id: o defeito não é de id
// temporário, é falta de idempotência em quem insere.
//
// Trocar em vez de ignorar porque a versão que chega depois é a mais
// nova — a do servidor, com `created_at` e o que mais o banco preencher.
export function inserirObra(obras, nova) {
  const lista = Array.isArray(obras) ? obras : [];
  if (!nova || nova.id == null) return lista;
  // O Realtime pode confirmar a criação antes ou depois de a resposta
  // se perder. A cópia temporária mantém as edições locais e continua
  // bloqueando writes diretos até a fila confirmar/remapear a identidade.
  const pendente = lista.find((o) => o && o.id === `tmp_${nova.id}`);
  if (pendente) nova = { ...nova, ...pendente };
  const real = String(nova.id).startsWith("tmp_") ? String(nova.id).slice(4) : null;
  const i = lista.findIndex((o) => o && (o.id === nova.id || (real && o.id === real)));
  if (i === -1) return [nova, ...lista];
  const copia = lista.slice();
  copia[i] = nova;
  return copia;
}

// ---------- Uma obra, mesclando campos ----------
// `trocarObra(obras, "3", { chapter: 12 })`
//
// Devolve o MESMO array quando o id não existe ou quando a mudança não
// muda nada. Nas outras vezes, um array novo em que só a obra alterada é
// um objeto novo.
export function trocarObra(obras, id, mudanca) {
  const lista = Array.isArray(obras) ? obras : [];
  const i = lista.findIndex((o) => o && o.id === id);
  if (i === -1) return lista;
  if (!mudanca || !mudaAlgo(lista[i], mudanca)) return lista;

  const nova = lista.slice();
  nova[i] = { ...lista[i], ...mudanca };
  return nova;
}

// ---------- Uma obra, trocando o objeto inteiro ----------
// Para `reverterObra`, que recoloca na tela o que o banco REALMENTE tem.
// Ali mesclar seria errado: um campo que o servidor não tem sobreviveria
// à mesclagem, e o ponto da função é justamente descartá-lo.
export function porObra(obras, id, nova) {
  const lista = Array.isArray(obras) ? obras : [];
  const i = lista.findIndex((o) => o && o.id === id);
  if (i === -1 || lista[i] === nova) return lista;

  const saida = lista.slice();
  saida[i] = nova;
  return saida;
}

// ---------- Várias de uma vez ----------
// `trocarVarias(obras, { "1": { tags: [...] }, "7": { tags: [...] } })`
//
// Existe porque arquivar em lote, aplicar status em lote e o remapeamento
// de ids depois da sincronização mexem em N obras numa gravação só. Fazer
// N chamadas de `trocarObra` daria N arrays intermediários.
//
// Aceita objeto simples ou Map — o store usa os dois.
export function trocarVarias(obras, mapa) {
  const lista = Array.isArray(obras) ? obras : [];
  if (!mapa) return lista;
  const pegar = (id) => (mapa instanceof Map ? mapa.get(id) : mapa[id]);

  let saida = null;
  for (let i = 0; i < lista.length; i++) {
    const o = lista[i];
    const mudanca = o && pegar(o.id);
    if (!mudanca || !mudaAlgo(o, mudanca)) continue;
    if (!saida) saida = lista.slice();
    saida[i] = { ...o, ...mudanca };
  }
  return saida || lista;
}

// ---------- por que NÃO existe um `trocarTodas` ----------
// Existia: recebia uma lista de ids e a MESMA mudança para todos, para
// o `aplicarEmLote`. Saiu quando o carimbo de fim entrou.
//
// A armadilha é que ele parece feito justamente para o caso em que não
// serve. "Marcar dez obras como Finalizado" não é a mesma mudança dez
// vezes: as que já estavam finalizadas não podem ser carimbadas de
// novo, então cada obra tem a sua. Quem alcançasse o atalho escreveria
// o bug de volta sem perceber, e ele só apareceria como datas
// duplicadas no diário de alguém, semanas depois.
//
// `trocarVarias` com um mapa id->mudança faz o mesmo trabalho e obriga
// a decidir por obra, que é o que o caso pede.

// ---------- Tirar da lista ----------
// Devolve o mesmo array quando não havia nada para tirar: apagar uma obra
// que já sumiu (outro aparelho apagou antes) não pode fazer a estante
// inteira redesenhar.
export function semObra(obras, id) {
  const lista = Array.isArray(obras) ? obras : [];
  return lista.some((o) => o && o.id === id) ? lista.filter((o) => o && o.id !== id) : lista;
}

// ---------- O retrato do banco, aplicado como se fossem eventos ----------
// Quando o canal de `obras` volta depois de ficar fora do ar (aba
// escondida, servidor recusando conexão, rede caída — ver
// lib/tempoReal.js), os eventos desse intervalo não vêm mais. O que se
// faz é pedir a estante inteira e aplicar a DIFERENÇA, com as mesmas
// regras do evento ao vivo em `useRealtimeObras`.
//
// Não é o `carregarObras`, de propósito: aquele é "começo de tudo" — ele
// solta a ordem congelada da tela e esquece os capítulos em voo, o que no
// meio do uso faria a lista pular e um clique no + voltar atrás.
//
// `antes` é a lista no instante em que a busca saiu; `atuais`, quando ela
// voltou. O que mudou AQUI no meio do caminho é mais novo que o retrato e
// fica como está. `manterCap(id, cap)` diz se o capítulo do retrato pode
// entrar — é o `capDoEventoVale`, passado por quem chama.
//
// Devolve a MESMA lista quando nada mudou: sem isso, cada recuperação
// redesenharia a estante inteira à toa.
export function aplicarRetrato({ antes, atuais, recebidas, manterCap = () => true }) {
  const listaAntes = Array.isArray(antes) ? antes : [];
  const lista = Array.isArray(atuais) ? atuais : [];
  if (!Array.isArray(recebidas)) return lista;

  const antesPorId = new Map(listaAntes.map((o) => [o && o.id, o]));
  const doBanco = new Map(recebidas.map((o) => [o && o.id, o]));
  let mudou = false;

  const resultado = [];
  for (const atual of lista) {
    if (!atual) continue;
    const vindo = doBanco.get(atual.id);
    if (!vindo) {
      // Sumiu do banco. Só sai se já estava aqui quando a busca saiu e
      // não é uma obra criada sem rede (id `tmp_`, que o banco ainda não
      // conhece): aí foi apagada em outro aparelho.
      const apagada = antesPorId.get(atual.id) === atual && !String(atual.id).startsWith("tmp_");
      if (apagada) {
        mudou = true;
        continue;
      }
      resultado.push(atual);
      continue;
    }
    // mexida aqui durante a busca: a versão local é a mais nova
    if (antesPorId.get(atual.id) !== atual) {
      resultado.push(atual);
      continue;
    }
    // Funde, e não substitui — o mesmo motivo do UPDATE ao vivo: a linha
    // pode não trazer tudo que a memória tem.
    const mudanca = { ...vindo };
    if (!manterCap(mudanca.id, mudanca.chapter)) delete mudanca.chapter;
    if (mudaAlgo(atual, mudanca)) {
      mudou = true;
      resultado.push({ ...atual, ...mudanca });
    } else {
      resultado.push(atual);
    }
  }

  // As que o banco tem e a tela não: criadas em outro aparelho. Uma que
  // estava aqui quando a busca saiu e não está mais foi apagada AQUI no
  // meio do caminho — essa não volta.
  let final = resultado;
  const naTela = new Set(lista.map((o) => o && o.id));
  for (const vindo of recebidas) {
    if (!vindo || naTela.has(vindo.id) || antesPorId.has(vindo.id)) continue;
    // `inserirObra` reconhece a cópia `tmp_` da mesma obra (criada sem
    // rede e já confirmada pelo banco) em vez de duplicar
    final = inserirObra(final, vindo);
    mudou = true;
  }

  return mudou ? final : lista;
}
