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

// ---------- Compartilhar pelo sistema ----------
// "Copiei o link — agora abra o WhatsApp e cole" são quatro passos no
// celular. A folha do sistema faz em um, e serve qualquer destino que a
// pessoa tenha instalado.
//
// ---------- é acréscimo, não troca ----------
// Devolve o que ACONTECEU, e não um booleano de sucesso, porque quem
// chama precisa saber qual das duas coisas dizer na tela: "link
// copiado!" é mentira depois de compartilhar pela folha, e some sem
// dizer nada depois de um cancelamento.
//
//   "compartilhado"  a folha abriu e a pessoa escolheu um destino
//   "cancelado"      a folha abriu e ela desistiu — NÃO é erro, e não
//                    pode virar plano B: copiar depois de cancelar é
//                    fazer o que ela acabou de recusar
//   "copiado"        não havia folha (PC, ou navegador sem a API), e o
//                    caminho de sempre resolveu
//   "falhou"         nem um nem outro
//
// O `AbortError` é o cancelamento, e é a única razão de este arquivo
// olhar o NOME do erro em vez de só cair no `catch` como os vizinhos.
// Confundir os dois é o defeito clássico desta API: a pessoa fecha a
// folha e o app anuncia "copiado!", com o link na área de transferência
// sem ela ter pedido.
export async function compartilhar({ titulo, texto, url }) {
  try {
    if (navigator.share) {
      await navigator.share({ title: titulo, text: texto, url });
      return "compartilhado";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelado";
    /* qualquer outra falha (sem gesto, destino recusou): cai no copiar */
  }
  return (await copiarTexto(url)) ? "copiado" : "falhou";
}

// ---------- Vibrar ----------
// Um toque curto para confirmar gesto que não tem confirmação visual
// imediata — hoje só o segurar-para-selecionar, que são 500ms de dedo
// parado sem nada dizendo que funcionou.
//
// NÃO EXISTE no Safari do iPhone: a Apple nunca implementou
// `navigator.vibrate`. Isto melhora o Android e é inerte no iOS, o que é
// esperado e não é defeito. Por isso nada pode DEPENDER de ter vibrado —
// a função devolve se aconteceu, e ninguém precisa perguntar.
//
// Vibração é como som: pouco é confirmação, muito é irritação. Se um dia
// houver um segundo lugar chamando isto, a pergunta a fazer antes é se
// aquele gesto já tem resposta visual — se tiver, não precisa.
export function vibrar(ms = 12) {
  try {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
      ? navigator.vibrate(ms)
      : false;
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
