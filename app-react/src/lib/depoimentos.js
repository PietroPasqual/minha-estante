// ---------- Depoimentos de amigos: a regra, sem tela e sem rede ----------
// O que um depoimento pode ser, o que cada estado quer dizer e como o
// erro do banco vira frase. A tela (`DepoimentosCard`, o modal de
// escrever) desenha; o serviço vai à rede; o `supabase/depoimentos.sql`
// decide de verdade. Este arquivo é o espelho dele no navegador — e, se
// os dois discordarem, o banco vence.

// O mesmo 500 do `depoimentos_texto_check`. O `depoimentos.test.js` lê o
// .sql e confere que os dois números continuam iguais.
export const LIMITE_DEPOIMENTO = 500;

// Os quatro estados do banco, com o que a tela diz de cada um. O rótulo
// de `pendente` fala com o AUTOR ("esperando aprovação") e o de
// `oculto` fala com os dois: é o único estado que ninguém escolheu.
export const STATUS = {
  pendente: "Esperando aprovação",
  aprovado: "Aprovado",
  recusado: "Recusado",
  oculto: "Escondido — a amizade acabou",
};

// ---------- traduzir o erro, e não engolir ----------
// Os gatilhos levantam mensagens curtas e estáveis (`so_amigos`,
// `bloqueio`, `limite`…), e o índice único chega como 23505. Cada uma
// vira uma frase que diz o que aconteceu e o que fazer. Mesmo desenho do
// `lib/denuncias.js`.
const MENSAGENS = {
  so_amigos: "Só amigos podem escrever um depoimento — e a amizade precisa estar aceita.",
  bloqueio: "Não dá para escrever um depoimento para esta pessoa.",
  limite: "Você escreveu muitos depoimentos hoje. Tente de novo amanhã.",
  autor_precisa_ser_voce: "Entre na sua conta para escrever.",
  dono_nao_edita_texto: "O texto é de quem escreveu. Você pode aprovar, recusar ou esconder.",
  status_invalido_para_o_dono: "Você pode aprovar, recusar ou esconder — só isso.",
  autor_nao_muda_status: "Quem aprova é a dona ou o dono do perfil.",
  nao_e_seu: "Este depoimento não é seu.",
  imutavel: "Este depoimento não pode ser movido de perfil.",
};

/**
 * @param {unknown} erro
 * @returns {string} frase para quem tentou
 */
export function mensagemDoErro(erro) {
  const e = /** @type {{ code?: string, message?: string }|null} */ (erro);
  const texto = String((e && e.message) || erro || "");
  const codigo = String((e && e.code) || "");
  for (const chave of Object.keys(MENSAGENS)) {
    if (texto.includes(chave)) return MENSAGENS[chave];
  }
  // O índice parcial: um por par enquanto não recusado. "Você já
  // escreveu" é aviso, e a tela oferece editar o que existe.
  if (codigo === "23505" || /duplicate key|unique/i.test(texto))
    return "Você já escreveu um depoimento para esta pessoa. Edite o que existe.";
  if (texto.includes("depoimentos_texto_check"))
    return `O depoimento precisa ter de 1 a ${LIMITE_DEPOIMENTO} caracteres.`;
  return "Não foi possível salvar o depoimento. Tente de novo.";
}

/**
 * Vale a pena ir ao banco? Barra o que o CHECK recusaria, sem gastar a
 * ida — e sem substituir a conferência de lá, que é a que vale.
 * @param {string} texto
 * @returns {string} vazio quando está tudo certo
 */
export function problemaNoTexto(texto) {
  const limpo = String(texto || "").trim();
  if (!limpo) return "Escreva alguma coisa antes de enviar.";
  if (limpo.length > LIMITE_DEPOIMENTO)
    return `O depoimento pode ter no máximo ${LIMITE_DEPOIMENTO} caracteres.`;
  return "";
}

/**
 * O que a tela mostra, repartido. A ordem dentro de cada monte é a que
 * veio do banco (mais novo primeiro).
 *
 * `meus` é o que EU escrevi neste perfil, em qualquer estado: o autor
 * precisa ver o próprio depoimento pendente ou recusado para poder
 * editá-lo ou apagá-lo, e ele não entra em `aprovados` duas vezes.
 *
 * @param {Array<{ id: string, autor_id: string, status: string }>} lista
 * @param {string|null|undefined} meuId
 */
export function repartir(lista, meuId) {
  const todos = Array.isArray(lista) ? lista : [];
  const meus = todos.filter((d) => meuId && d.autor_id === meuId);
  const alheios = todos.filter((d) => !meuId || d.autor_id !== meuId);
  return {
    meus,
    aprovados: alheios.filter((d) => d.status === "aprovado"),
    pendentes: alheios.filter((d) => d.status === "pendente"),
    recusados: alheios.filter((d) => d.status === "recusado"),
    ocultos: alheios.filter((d) => d.status === "oculto"),
  };
}

/**
 * Quem pode ESCREVER no perfil de alguém: amigo aceito, que não é a
 * própria pessoa. O banco confere de novo (e confere o bloqueio, que a
 * tela não enxerga dos dois lados) — aqui é para o botão não aparecer
 * onde o envio ia falhar.
 *
 * @param {{ euMesmo?: boolean, amigo?: boolean }|null|undefined} relacao  de `relacaoCom`
 */
export function podeEscrever(relacao) {
  return !!relacao && !relacao.euMesmo && !!relacao.amigo;
}
