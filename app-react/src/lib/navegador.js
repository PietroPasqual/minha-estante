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
  } catch (e) {
    /* negado ou sem permissão: tenta o jeito antigo */
  }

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

// Rolar um elemento até a vista, sem quebrar se não der.
export function rolarAteVer(el, opcoes = { block: "end" }) {
  if (!el) return;
  try {
    if (typeof el.scrollIntoView === "function") el.scrollIntoView(opcoes);
    else if (el.parentElement) el.parentElement.scrollTop = el.parentElement.scrollHeight;
  } catch (e) {
    /* sem rolagem automática, mas nada quebra */
  }
}
