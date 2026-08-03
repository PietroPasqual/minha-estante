// ---------- Recursos do navegador, com rede de proteção ----------
// Reunidos aqui porque cada um deles já causou (ou poderia causar) o
// mesmo problema: uma API indisponível derrubando a tela inteira.

// Copiar texto. Devolve true só se realmente copiou.
export async function copiarTexto(texto) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch (e) { /* negado ou sem permissão: tenta o jeito antigo */ }

  // reserva: campo temporário + execCommand (funciona em navegador antigo
  // e quando a área de transferência exige gesto do usuário)
  try {
    const campo = document.createElement("textarea");
    campo.value = texto;
    campo.setAttribute("readonly", "");
    campo.style.position = "fixed";
    campo.style.opacity = "0";
    document.body.appendChild(campo);
    campo.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(campo);
    return ok;
  } catch (e) {
    return false;
  }
}

// Baixar um arquivo gerado na hora.
export function baixarArquivo(conteudo, nome, tipo = "application/json") {
  try {
    const blob = new Blob([conteudo], { type: tipo });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (e) {
    return false;
  }
}

// Compartilhar pelo menu do sistema (Web Share API). O app já é PWA, e
// no celular isso abre a folha nativa com WhatsApp, Instagram, Discord.
//
// Devolve o que ACONTECEU, não um booleano, porque quem chama precisa
// distinguir três coisas diferentes:
//
//   "compartilhado"  a folha do sistema abriu e a pessoa escolheu
//   "cancelado"      ela abriu e a pessoa desistiu — NÃO é erro, e
//                    mostrar "falhou" aqui seria mentir
//   "reserva"        o navegador não tem a API (todo desktop, boa parte
//                    dos casos), então quem chama decide o plano B
//
// A distinção importa: navigator.share rejeita com AbortError quando se
// fecha a folha, e tratar isso como falha faria o app acusar erro toda
// vez que alguém mudasse de ideia.
export async function compartilhar({ titulo, texto, url, arquivos }) {
  const dados = {};
  if (titulo) dados.title = titulo;
  if (texto) dados.text = texto;
  if (url) dados.url = url;
  if (arquivos && arquivos.length) dados.files = arquivos;

  if (!navigator.share) return "reserva";
  // canShare é obrigatório antes de mandar arquivo: um navegador pode
  // ter share e mesmo assim recusar imagens
  if (dados.files && !(navigator.canShare && navigator.canShare(dados))) return "reserva";

  try {
    await navigator.share(dados);
    return "compartilhado";
  } catch (e) {
    return e && e.name === "AbortError" ? "cancelado" : "reserva";
  }
}

// Baixar um Blob já pronto (imagem gerada, por exemplo). Separado do
// baixarArquivo acima porque aquele monta o Blob a partir de texto.
export function baixarBlob(blob, nome) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (e) {
    return false;
  }
}

// Rolar um elemento até a vista, sem quebrar se não der.
export function rolarAteVer(el, opcoes = { block: "end" }) {
  if (!el) return;
  try {
    if (typeof el.scrollIntoView === "function") el.scrollIntoView(opcoes);
    else if (el.parentElement) el.parentElement.scrollTop = el.parentElement.scrollHeight;
  } catch (e) { /* sem rolagem automática, mas nada quebra */ }
}
