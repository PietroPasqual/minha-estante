// ---------- O carteiro das mensagens que chegam ----------
// Uma lista de ouvintes, e nada mais. Não fala com o Supabase, não sabe
// o que é uma conversa e não guarda mensagem nenhuma.
//
// ---------- por que ele existe ----------
// O app tinha DUAS assinaturas de Realtime na mesma tabela, com o mesmo
// filtro, byte a byte:
//
//   msgs-<eu>          hooks/useMensagens.js   sempre ligado
//   chat-<eu>-<alvo>   services/chatService.js só com a conversa aberta
//
// As duas em `mensagens`, as duas com `para=eq.<eu>`. Dois canais com o
// mesmo filtro recebem duas ENTREGAS do mesmo INSERT — e a cota de
// Realtime conta as duas. Enquanto uma conversa 1:1 estava aberta, toda
// mensagem custava o dobro.
//
// O canal de sempre já recebia tudo que é dirigido a você: o do chat não
// trazia dado nenhum a mais, só repetia o fluxo e filtrava `de === alvo`
// no cliente. A segunda assinatura não existia por necessidade de dados,
// existia por conveniência de código.
//
// Agora o `useMensagens` publica aqui e o chat escuta. Uma assinatura
// remota, dois interessados.
//
// ---------- por que uma lista, e não um campo do store ----------
// Guardar "a última mensagem" no Zustand parece mais simples e tem um
// defeito silencioso: duas mensagens que cheguem no mesmo tique são
// agrupadas pelo React, e a conversa só veria a segunda. A primeira
// sumiria da tela sem erro nenhum. Uma lista de ouvintes entrega uma por
// uma, na ordem em que chegaram.
//
// O chat de GRUPO não passa por aqui: ele lê `grupo_mensagens`, outra
// tabela, e nunca teve canal duplicado.

const ouvintes = new Set();

// Devolve a função que cancela — o mesmo contrato do `removeChannel` que
// estava aqui antes, para quem chama não notar a troca.
export function ouvirMensagens(aoChegar) {
  if (typeof aoChegar !== "function") return () => {};
  ouvintes.add(aoChegar);
  return () => ouvintes.delete(aoChegar);
}

// Um ouvinte que estoure não pode impedir os outros de receber: o chat
// aberto e o aviso de não lida são independentes, e uma falha no desenho
// de um não é motivo para o outro perder a mensagem.
export function publicarMensagem(msg) {
  if (!msg) return;
  for (const ouvinte of [...ouvintes]) {
    try {
      ouvinte(msg);
    } catch (e) {
      /* segue para o próximo */
    }
  }
}

// Só para os testes: sem isto, um ouvinte esquecido por um teste recebe
// as mensagens do seguinte.
export function limparOuvintes() {
  ouvintes.clear();
}
