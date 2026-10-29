// Envio de e-mail. Com RESEND_API_KEY usa a API do Resend (HTTP, sem
// dependência); sem ela, escreve o link no log do servidor — suficiente
// para o operador repassar um link de redefinição numa emergência.
export function criarEmail({ chave, de, log = console.log, fetchImpl = fetch }) {
  return async function enviar({ para, assunto, texto }) {
    if (!chave) {
      log(`[e-mail sem provedor] para=${para} assunto="${assunto}"\n${texto}`);
      return;
    }
    const r = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" },
      body: JSON.stringify({ from: de, to: [para], subject: assunto, text: texto }),
    });
    if (!r.ok) throw new Error(`Resend respondeu ${r.status}`);
  };
}
