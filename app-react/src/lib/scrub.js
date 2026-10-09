// ---------- Limpeza do que sai para o rastreador de erros ----------
// Fica separado do observador.js de propósito: é a parte que não pode
// falhar, e aqui ela roda em teste sem SDK nenhum no meio.
//
// A regra é uma só — o relatório de erro tem que dizer O QUE quebrou,
// nunca PARA QUEM nem SOBRE O QUÊ. O app tem chat, estante de outras
// pessoas e um token de acesso na URL; nada disso ajuda a consertar um
// bug e todo mundo custa caro se vazar.

// `?share=` e `?lista=` NÃO são identificadores, são credenciais: quem
// tem o link abre a estante ou a coleção sem login. Num log de erro,
// virariam chaves de acesso guardadas em texto, lidas por quem der
// suporte e mantidas em retenção fora do nosso controle.
const PARAMS_PROIBIDOS = [
  "share",
  "lista",
  "access_token",
  "refresh_token",
  "token",
  "code",
  "apikey",
];

// O PostgREST põe o filtro na query string: `?user_id=eq.<uuid>` e
// `?para=eq.<uuid>` viajam em toda leitura. Numa migalha de rede isso
// vira um índice de quem-consultou-o-quê.
const PARAMS_QUE_IDENTIFICAM = /^(user_id|obra_id|de|para|dono|grupo_id|share_id|id)$/;

const SEGREDO = "[removido]";

// Preserva o endereço (útil para saber onde quebrou) e apaga o valor de
// tudo que identifica ou dá acesso. Devolve a entrada quando não for uma
// URL — nunca lança, porque isto roda dentro do beforeSend e uma exceção
// ali derruba o envio inteiro.
export function limparUrl(url) {
  if (!url || typeof url !== "string") return url;
  try {
    const u = new URL(url, "https://local.invalid");
    let mexeu = false;

    for (const chave of [...u.searchParams.keys()]) {
      if (PARAMS_PROIBIDOS.includes(chave.toLowerCase()) || PARAMS_QUE_IDENTIFICAM.test(chave)) {
        u.searchParams.set(chave, SEGREDO);
        mexeu = true;
      }
    }
    if (!mexeu) return url;

    // URL relativa entrou com base falsa; devolve relativa como veio
    return /^https?:\/\//i.test(url) ? u.toString() : u.pathname + u.search + u.hash;
  } catch (e) {
    return url;
  }
}

// Fragmento (#) também carrega token em fluxo de recuperação de senha do
// Supabase, e ele nem chega ao servidor — mas chega ao Sentry.
export function limparEndereco(url) {
  const semQuery = limparUrl(url);
  if (typeof semQuery !== "string") return semQuery;
  return semQuery.replace(/#.*$/, (frag) =>
    /access_token|refresh_token|type=recovery/i.test(frag) ? "#" + SEGREDO : frag
  );
}

// Migalha de rede: é onde o filtro do PostgREST aparece com mais
// frequência, e limpar aqui evita que ele chegue ao beforeSend.
export function limparMigalha(migalha) {
  if (!migalha) return migalha;
  const m = { ...migalha };

  if (m.data && typeof m.data === "object") {
    m.data = { ...m.data };
    if (m.data.url) m.data.url = limparEndereco(m.data.url);
    if (m.data.to) m.data.to = limparEndereco(m.data.to);
    if (m.data.from) m.data.from = limparEndereco(m.data.from);
  }
  // migalha de clique guarda o texto do elemento: num chat isso é o
  // conteúdo da mensagem
  if (m.category === "ui.click" || m.category === "ui.input") return null;

  return m;
}

// O evento inteiro. Três frentes: endereço, identidade e texto livre.
export function limparEvento(evento) {
  if (!evento) return evento;
  const e = { ...evento };

  if (e.request) {
    e.request = { ...e.request };
    if (e.request.url) e.request.url = limparEndereco(e.request.url);
    // cabeçalho e cookie nunca ajudam a consertar bug de front
    delete e.request.headers;
    delete e.request.cookies;
    delete e.request.data;
  }

  // Só o id importa para agrupar "quantas pessoas viram este erro".
  // Nome e e-mail não acrescentam nada e são dado pessoal.
  if (e.user) e.user = e.user.id ? { id: e.user.id } : undefined;

  if (Array.isArray(e.breadcrumbs)) {
    e.breadcrumbs = e.breadcrumbs.map(limparMigalha).filter(Boolean);
  } else if (e.breadcrumbs && Array.isArray(e.breadcrumbs.values)) {
    e.breadcrumbs = {
      ...e.breadcrumbs,
      values: e.breadcrumbs.values.map(limparMigalha).filter(Boolean),
    };
  }

  // O texto de um erro pode carregar o que o usuário digitou: uma
  // mensagem de chat, o nome de uma obra. Endereço dentro dele passa
  // pela mesma limpeza.
  if (typeof e.message === "string") e.message = limparTexto(e.message);
  if (e.exception && Array.isArray(e.exception.values)) {
    e.exception = {
      ...e.exception,
      values: e.exception.values.map((v) =>
        v && typeof v.value === "string" ? { ...v, value: limparTexto(v.value) } : v
      ),
    };
  }

  return e;
}

// URL solta no meio de um texto de erro passa despercebida pelas regras
// acima, que só olham campos estruturados.
const URL_NO_TEXTO = /https?:\/\/[^\s"')]+/gi;

export function limparTexto(texto) {
  if (!texto || typeof texto !== "string") return texto;
  return (
    texto
      .replace(URL_NO_TEXTO, (u) => limparEndereco(u))
      // e-mail solto: aparece em erro de autenticação do Supabase
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, SEGREDO)
  );
}
