// ---------- Feature: Chat (a migrar) ----------
// Chat 1-a-1 e chat de grupo, ambos em realtime via Supabase.
// No app atual: funções abrirChat(), enviarMensagem(), gmsgHTML()...
//
// Ao migrar, o realtime do Supabase encaixa bem com useEffect:
// você "assina" o canal quando o chat abre e "desassina" quando fecha.
//
// Exemplo do padrão que será usado aqui:
//
//   useEffect(() => {
//     const canal = sb.channel("chat:" + amigoId)
//       .on("postgres_changes", { event: "INSERT", ... }, (payload) => {
//         setMensagens((m) => [...m, payload.new]);
//       })
//       .subscribe();
//     return () => sb.removeChannel(canal); // limpa ao fechar
//   }, [amigoId]);

export default function Chat() {
  return (
    <div className="chat-placeholder">
      <p>Chat em tempo real — a migrar.</p>
    </div>
  );
}
