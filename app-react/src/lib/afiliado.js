import { TIPOS } from "./helpers";

// ---------- Link de compra, com etiqueta de afiliado ----------
// O app já sabe o que a pessoa lê. Um caminho para comprar o volume
// monetiza uma intenção que existe, em vez de vender atenção — não pede
// nada de quem não quer, não ocupa espaço no card e some inteiro quando
// não está configurado.
//
// ---------- só onde comprar faz sentido ----------
// Mangá e livro têm volume físico à venda, e é o que se compra no Brasil
// pela Amazon. Anime, série, dorama e filme ficam de fora: mandar alguém
// "comprar" um episódio que ela assina numa plataforma é um botão que
// atrapalha mais do que serve, e a comissão de mídia física nesses casos
// é quase nada.
const TIPOS_COM_LOJA = new Set(["manga", "livro"]);

// A etiqueta vem do ambiente pelo mesmo motivo da chave Pix (ver
// lib/apoio.js): é dado da conta de quem recebe, e não tem por que ficar
// no histórico do GitHub. Sem ela não há link nenhum — que é o estado de
// quem clonar este repositório.
export const TAG = (import.meta.env.VITE_AMAZON_TAG || "").trim();

// ---------- busca, e não produto ----------
// O app não guarda o código do produto (ASIN), e inventar um levaria a
// pessoa para a página errada. A busca pelo nome, restrita a livros
// (`i=stripbooks`), cai no volume certo na maioria das vezes e nunca cai
// num produto que não existe.
export function linkDeCompra(obra) {
  if (!TAG || !obra) return null;
  // Espelha o `tipoDe`: obra sem tipo, ou com um tipo que não existe
  // mais, conta como mangá em todo o resto do app — e tem de contar aqui
  // também, senão o botão sumiria de obras que a estante mostra como
  // mangá.
  const tipo = TIPOS[obra.tipo] ? obra.tipo : "manga";
  if (!TIPOS_COM_LOJA.has(tipo)) return null;
  const nome = (obra.name || "").trim();
  if (!nome) return null;
  const busca = encodeURIComponent(nome);
  return `https://www.amazon.com.br/s?k=${busca}&i=stripbooks&tag=${encodeURIComponent(TAG)}`;
}
