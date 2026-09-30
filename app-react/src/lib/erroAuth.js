// ---------- O que dizer quando o login/cadastro/senha falha ----------
// Função pura: recebe o erro que o Supabase devolveu e entrega a frase
// que a pessoa lê. Sem React, sem Supabase, sem rede.
//
// ---------- por que isto virou um arquivo ----------
// O app é inteiro em português e o Auth do Supabase responde em inglês.
// Até aqui a tela mostrava `err.message` cru, com UMA exceção traduzida
// à mão dentro do ConfiguracoesTab ("same password"). Duas telas
// mostram esses erros — a de entrada e a de Configurações —, e a
// tradução existia só numa.
//
// O empurrão foi ligar a proteção contra senha vazada no painel. Ela
// cria um caminho de erro que NUNCA existiu, e o pior possível: a pessoa
// digita uma senha de 6 caracteres, que é o que a tela pede, e recebe em
// inglês que a senha é "weak and easy to guess" — sem nada explicando
// que o problema não é o tamanho, é a senha ter aparecido em vazamento.
//
// ---------- o que NÃO se faz aqui ----------
// Nada é engolido. Erro que não está na tabela volta com a mensagem
// original: uma frase genérica bonitinha esconderia justamente o caso
// raro, que é quando a mensagem de verdade importa.

// ---------- o sinal preciso da senha vazada ----------
// O supabase-js devolve `AuthWeakPasswordError` com uma lista de
// motivos: 'length' (curta), 'characters' (pouca variedade) e 'pwned'
// (apareceu em vazamento). É por essa lista que se separa "curta" de
// "vazada" — as duas chegam com o mesmo código `weak_password`, e
// adivinhar pela frase em inglês quebraria no dia em que ela mudasse.
function porMotivo(erro) {
  const motivos = (erro && erro.reasons) || [];
  if (!Array.isArray(motivos) || !motivos.length) return null;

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

// Quando a lista de motivos não vem (versão antiga da biblioteca, erro
// vindo direto da API), sobra a frase. Cada padrão é largo de propósito:
// o texto do Supabase muda entre versões, e é melhor reconhecer a mais
// do que deixar passar.
const PELA_FRASE = [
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
// O número é o que serve — dizer "espere um pouco" quando o servidor
// disse quanto tempo é jogar fora a única informação útil.
const ESPERA = /you can only request this after (\d+) second/i;

export function mensagemDeAuth(erro, padrao = "Não foi possível continuar.") {
  if (!erro) return padrao;

  const pelosMotivos = porMotivo(erro);
  if (pelosMotivos) return pelosMotivos;

  const bruta = typeof erro === "string" ? erro : erro.message || "";
  if (!bruta) return padrao;

  const espera = bruta.match(ESPERA);
  if (espera) return `Espere ${espera[1]} segundos antes de tentar de novo.`;

  for (const [padraoRegex, frase] of PELA_FRASE) {
    if (padraoRegex.test(bruta)) return frase;
  }

  // Desconhecido: devolve o que veio. Ver o cabeçalho do arquivo.
  return bruta;
}

// ---------- "confirme o e-mail" é um ESTADO, e não só uma frase ----------
// Com "Confirm email" ligado no painel, entrar antes de clicar no link
// devolve este erro. A tela precisa saber que é ELE — e não só mostrar a
// frase — para oferecer o reenvio do link. O código (`email_not_confirmed`)
// vem nas versões atuais do supabase-js; a frase fica de reserva, pelo
// mesmo motivo do `PELA_FRASE` acima.
export function ehEmailNaoConfirmado(erro) {
  if (!erro) return false;
  if (typeof erro === "object" && erro.code === "email_not_confirmed") return true;
  const bruta = typeof erro === "string" ? erro : erro.message || "";
  return /email not confirmed/i.test(bruta);
}

// ---------- o link do e-mail que voltou com erro ----------
// Link de confirmação (ou de recuperação) vencido, já usado, ou aberto
// duas vezes: o Supabase devolve a pessoa para o app com
// `#error=access_denied&error_code=otp_expired&error_description=...`
// no endereço. O app não dizia nada — a pessoa caía na tela de entrada
// sem saber que o clique no e-mail tinha falhado, e tentava entrar com
// uma conta ainda não confirmada.
//
// Lê o fragmento (`#`) e a busca (`?`), porque o fluxo implícito devolve
// num e o fluxo PKCE no outro. Devolve a frase, ou `null` quando o
// endereço não traz erro de autenticação.
export function erroDoLink(fragmento = "", busca = "") {
  const ler = (s) => new URLSearchParams(String(s || "").replace(/^[#?]/, ""));
  const f = ler(fragmento);
  const b = ler(busca);
  const codigo = f.get("error_code") || b.get("error_code");
  const descricao = f.get("error_description") || b.get("error_description") || "";
  if (!codigo && !descricao) return null;

  if (codigo === "otp_expired" || /expired|invalid/i.test(descricao)) {
    return "Esse link expirou ou já foi usado. Entre com seu e-mail e senha — se a conta ainda não foi confirmada, dá para pedir um link novo.";
  }
  return "Não foi possível abrir o link do e-mail. Tente entrar com seu e-mail e senha.";
}
