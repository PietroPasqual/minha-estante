// ---------- os tipos do `web-push`, como o esm.sh o entrega ----------
// Este arquivo NÃO roda. Ele existe para o `deno check` do ci.yml, e é
// referenciado por um `// @deno-types` no `avisar-capitulos/index.ts` —
// um comentário, que nenhum empacotador segue. O import de lá continua
// byte a byte o que sempre foi.
//
// ---------- por que ele foi preciso ----------
// O `web-push` é CommonJS. O `@types/web-push`, que o esm.sh anuncia
// pelo cabeçalho `X-TypeScript-Types`, descreve isso com `export =` — e
// `export =` não tem exportação padrão. O código faz
// `import webpush from …`, e o verificador recusa:
//
//   TS1192: Module '"https://esm.sh/@types/web-push@3.6.4/index.d.ts"'
//           has no default export.
//
// Só que o esm.sh CONVERTE o módulo para ESM e serve, sim, uma
// exportação padrão. Quem está errado não é o código nem o esm.sh: é a
// declaração, que descreve o pacote no npm e não o que aquele endereço
// devolve. Foi a primeira execução do `deno check` no CI que mostrou —
// aqui a política de rede barra o esm.sh, e a medição local resolvia o
// mesmo pacote pelo npm, onde o Deno aplica interop de CJS sozinho.
//
// ---------- por que não foi consertado no import ----------
// Trocar para `npm:web-push@3.6.7` ou para `import * as` conserta o tipo
// e MUDA O QUE É PUBLICADO numa função que manda notificação. Sem poder
// testar contra o esm.sh de verdade, seria trocar um erro de tipo por um
// risco de push que para de sair calado. A correção fica onde o defeito
// está: na declaração.
//
// ---------- e ele não cala o verificador ----------
// Estão aqui só os dois membros que o `avisar-capitulos` usa, com a
// assinatura que ele chama. Um terceiro membro, ou um argumento a mais,
// continua sendo erro — conferido: `webpush.naoExiste()` sobre uma
// declaração assim dá TS2339. Isto descreve; não afrouxa.
//
// Se um dia o import mudar de endereço, apague este arquivo e veja o que
// o `deno check` diz antes de escrever outro.

/** Uma inscrição de push, como o navegador a entrega. */
interface InscricaoPush {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

declare const webpush: {
  /** (assunto, chave pública VAPID, chave privada VAPID) */
  setVapidDetails(assunto: string, publica: string, privada: string): void;
  sendNotification(inscricao: InscricaoPush, carga: string): Promise<unknown>;
};

export default webpush;
