// ---------- Reconciliação de mensagens do chat ----------
// Decide como uma mensagem recebida pelo realtime entra na lista atual.
// Separado do componente para poder testar o caso chato: no grupo, a
// minha própria mensagem volta pelo canal e não pode duplicar a versão
// otimista que já mostrei.
export function reconciliarMensagem(atuais, nova, meuId) {
  if (atuais.some((m) => m.id === nova.id)) return atuais;   // já recebida

  if (nova.de === meuId) {
    const i = atuais.findIndex(
      (m) => String(m.id).startsWith("tmp-") && m.texto === nova.texto
    );
    if (i !== -1) {
      const copia = [...atuais];
      copia[i] = nova;      // troca a otimista pela oficial do banco
      return copia;
    }
  }
  return [...atuais, nova];
}
