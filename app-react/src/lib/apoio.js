// ---------- Apoiar o Estanty ----------
// O app é de graça, não tem anúncio e não vende dado. O que ele custa é
// o domínio e a hospedagem, e essa conta é de uma pessoa só.
//
// ---------- por que variável de ambiente, e não constante aqui ----------
// A chave Pix é um dado pessoal — costuma ser o CPF, o telefone ou o
// e-mail de quem recebe. Escrita neste arquivo ela iria para o GitHub,
// que é público, e ficaria no histórico para sempre mesmo depois de
// trocada. Nas variáveis do Pages ela entra no bundle (que é público de
// qualquer jeito, e precisa ser: é para as pessoas copiarem) sem passar
// pelo repositório.
//
// ---------- e por que o cartão SOME quando não há nada ----------
// Um cartão "Apoiar" com a chave vazia, ou com um `undefined` no lugar
// dela, seria pior que não existir: alguém copiaria um texto que não é
// chave nenhuma. Sem configuração, a seção simplesmente não aparece —
// que é o estado de quem clonar este repositório.
const limpar = (v) => (typeof v === "string" ? v.trim() : "");

export const PIX = limpar(import.meta.env.VITE_PIX_CHAVE);
export const APOIO_URL = limpar(import.meta.env.VITE_APOIO_URL);

// O link externo (Ko-fi, Buy Me a Coffee, Apoia.se) só vale se for
// endereço de verdade: um valor mal colado viraria um botão que não vai
// a lugar nenhum, e `http://` sem `s` mandaria a pessoa para uma página
// sem cadeado para digitar dado de pagamento.
export const linkValido = (url) => /^https:\/\/\S+$/.test(url);

// Recebe os valores por parâmetro, com o padrão vindo do ambiente: é o
// que torna a DECISÃO testável. Sem isso ela só existiria lida do
// `import.meta.env`, que nos testes vem sempre vazio — e o teste de
// mutação mostrou que trocá-la por `() => true` não quebrava nada.
export const temApoio = (pix = PIX, url = APOIO_URL) => Boolean(pix) || linkValido(url);
