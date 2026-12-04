// ---------- Reconciliação de mensagens do chat ----------
// Decide como uma mensagem recebida pelo realtime entra na lista atual.
// Separado do componente para poder testar o caso chato: no grupo, a
// minha própria mensagem volta pelo canal e não pode duplicar a versão
// otimista que já mostrei.

// ---------- `tmp_`, que é o que o app gera ----------
// A conversa cria a mensagem otimista com `idTemporario()` (lib/fila.js),
// que devolve `tmp_<uuid>`. Esta função procurava `tmp-`, com hífen — o
// formato de uma versão antiga. Nunca casava: no grupo, a minha mensagem
// voltava pelo canal e aparecia DUAS vezes até reabrir a conversa.
// Aceita os dois para não depender de qual versão gerou o id.
const ehOtimista = (m) => /^tmp[_-]/.test(String(m && m.id));

export function reconciliarMensagem(atuais, nova, meuId) {
  if (atuais.some((m) => m.id === nova.id)) return atuais; // já recebida

  if (nova.de === meuId) {
    const i = atuais.findIndex((m) => ehOtimista(m) && m.texto === nova.texto);
    if (i !== -1) {
      const copia = [...atuais];
      copia[i] = nova; // troca a otimista pela oficial do banco
      return copia;
    }
  }
  return [...atuais, nova];
}

// ---------- Histórico novo + o que já estava na tela ----------
// Usado quando o histórico chega do banco e a conversa já tinha
// mensagens: na abertura (o tempo real pode entregar uma ANTES do
// histórico responder) e na recuperação depois de o canal ficar fora do
// ar (lib/tempoReal.js).
//
// Três regras:
//
//   1. o que veio do banco vale; o que estava na tela e o banco também
//      trouxe (mesmo id) não duplica;
//   2. uma otimista minha some quando o banco trouxe uma mensagem minha
//      com o mesmo texto que a tela AINDA NÃO TINHA — essa é a
//      confirmação dela. "Ainda não tinha" é o que impede um "ok" de
//      ontem de engolir o "ok" que acabei de mandar;
//   3. a ordem é a do relógio (`created_at`), com as otimistas no fim.
//      Sem ordenar, numa conversa de mais de 100 mensagens a recuperação
//      devolve as 100 mais novas e as que ficaram de fora do recorte iam
//      parar DEPOIS delas.
export function mesclarHistorico(atuais, recebidas, meuId) {
  const naTela = new Set(atuais.map((m) => m.id));
  const doBanco = new Set(recebidas.map((m) => m.id));
  // as minhas que chegaram agora, por texto — cada uma confirma UMA otimista
  const confirmacoes = new Map();
  for (const m of recebidas) {
    if (m.de !== meuId || naTela.has(m.id)) continue;
    confirmacoes.set(m.texto, (confirmacoes.get(m.texto) || 0) + 1);
  }

  const resultado = [...recebidas];
  for (const m of atuais) {
    if (doBanco.has(m.id)) continue;
    if (ehOtimista(m) && m.de === meuId && confirmacoes.get(m.texto) > 0) {
      confirmacoes.set(m.texto, confirmacoes.get(m.texto) - 1);
      continue;
    }
    resultado.push(m);
  }

  const reais = resultado.filter((m) => !ehOtimista(m));
  const otimistas = resultado.filter(ehOtimista);
  // `sort` é estável: mesmo horário mantém a ordem de chegada
  reais.sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
  return [...reais, ...otimistas];
}
