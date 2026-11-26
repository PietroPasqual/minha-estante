// ---------- o que dizer quando a entrada falha ----------
// Função pura: recebe o erro que o Supabase devolveu e entrega a frase que a
// pessoa lê. O app é inteiro em português e o Auth responde em inglês.
//
// ---------- nada é engolido ----------
// Erro que não está na tabela volta com a mensagem original. Uma frase
// genérica bonitinha esconderia justamente o caso raro, que é quando a
// mensagem de verdade importa.

// ---------- o sinal preciso da senha vazada ----------
// O supabase-js devolve `AuthWeakPasswordError` com uma lista de motivos:
// 'length' (curta), 'characters' (pouca variedade) e 'pwned' (apareceu em
// vazamento). É por essa lista que se separa "curta" de "vazada" — as duas
// chegam com o mesmo código `weak_password`, e adivinhar pela frase em
// inglês quebraria no dia em que ela mudasse.
//
// Sem isso, a pessoa digita uma senha de 6 caracteres — que é o que a tela
// pede — e recebe em inglês que a senha é "weak and easy to guess", sem nada
// explicando que o problema não é o tamanho.
function porMotivo(erro: { reasons?: unknown }): string | null {
  const motivos = erro.reasons;
  if (!Array.isArray(motivos) || motivos.length === 0) return null;

  if (motivos.includes("pwned")) {
    return "Essa senha já apareceu em vazamentos conhecidos. Escolha outra — o tamanho não é o problema.";
  }
  if (motivos.includes("length")) {
    return "Senha curta demais. Use pelo menos 6 caracteres.";
  }
  if (motivos.includes("characters")) {
    return "Essa senha precisa misturar mais tipos de caractere (letras, números, símbolos).";
  }
  return null;
}

// Cada padrão é largo de propósito: o texto do Supabase muda entre versões,
// e é melhor reconhecer a mais do que deixar passar.
const PELA_FRASE: [RegExp, string][] = [
  [
    /pwned|leaked|known to be weak|easy to guess/i,
    "Essa senha já apareceu em vazamentos conhecidos. Escolha outra — o tamanho não é o problema.",
  ],
  [
    /should be different|same password|different from the old/i,
    "A nova senha precisa ser diferente da atual.",
  ],
  [/password should be at least/i, "Senha curta demais. Use pelo menos 6 caracteres."],
  [/invalid login credentials/i, "E-mail ou senha incorretos."],
  [
    /already registered|already been registered|user already exists/i,
    "Esse e-mail já tem conta. Tente entrar em vez de criar.",
  ],
  [/email not confirmed/i, "Confirme seu e-mail pelo link que enviamos antes de entrar."],
  [/invalid email|unable to validate email/i, "Esse e-mail não parece válido."],
  [/rate limit|too many requests/i, "Muitas tentativas seguidas. Espere um pouco e tente de novo."],
  [
    /failed to fetch|network|networkerror/i,
    "Sem conexão com o servidor. Verifique a internet e tente de novo.",
  ],
];

// "For security purposes, you can only request this after 47 seconds."
// O número é o que serve — dizer "espere um pouco" quando o servidor disse
// quanto tempo é jogar fora a única informação útil.
const ESPERA = /you can only request this after (\d+) second/i;

export function mensagemDeAuth(erro: unknown, padrao = "Não foi possível continuar."): string {
  if (!erro) return padrao;

  if (typeof erro === "object") {
    const pelosMotivos = porMotivo(erro as { reasons?: unknown });
    if (pelosMotivos) return pelosMotivos;
  }

  const bruta = typeof erro === "string" ? erro : ((erro as { message?: string }).message ?? "");
  if (!bruta) return padrao;

  const espera = ESPERA.exec(bruta);
  if (espera) return `Espere ${espera[1]} segundos antes de tentar de novo.`;

  for (const [padraoRegex, frase] of PELA_FRASE) {
    if (padraoRegex.test(bruta)) return frase;
  }

  return bruta;
}
