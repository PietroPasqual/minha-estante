import vetor from "@/nucleo/vetores/auth.json";

// ---------- identidade: nome e @nick aparecem para estranhos ----------
// A lista de raízes vem do `lib/moderacao.js` da web, por vetor gerado —
// transcrever vinte e uma raízes à mão é errar uma. O app só faz a busca.
const RAIZES = vetor.moderacao.raizes as string[];

// As que valem COLADAS são menos: a fronteira de palavra é buraco num @nick
// (ninguém escreve "eu odeio merda" num campo de @nick), mas sem fronteira
// algumas raízes colidem com palavra comum do português:
//
//   puta, puto, putari   computador, deputado, reputação, disputa, amputação
//   viad                 enviado, aviador, desviado
//   cuz                  cuscuz
//
// A web conferiu contra 83 palavras comuns: zero colisões com o subconjunto.
const SO_COM_FRONTEIRA = ["puta", "puto", "putari", "viad", "cuz"];

const PADRAO = new RegExp(`\\b(${RAIZES.join("|")})\\w*`, "i");
const PADRAO_COLADO = new RegExp(
  `(${RAIZES.filter((r) => !SO_COM_FRONTEIRA.includes(r)).join("|")})`,
  "i"
);

const semAcento = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

// ---------- texto livre: só com fronteira de palavra ----------
// O `encontrarPalavrao` da web, que filtra a resenha (Passo 9c, ADR 0029).
// Num texto corrido a fronteira resolve: "computador" não cai em "puta",
// e o que vai colado ("euodeiomerda") não é como alguém escreve uma frase.
export function encontrarPalavrao(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const m = PADRAO.exec(semAcento(String(texto)).toLowerCase());
  return m ? m[0] : null;
}

// Devolve a forma NORMALIZADA, e não o trecho digitado: é ela que vai para a
// frase censurada, e o trecho cru poderia levar o acento de volta para a
// tela.
export function encontrarEmIdentidade(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const limpo = semAcento(String(texto)).toLowerCase();
  const comFronteira = PADRAO.exec(limpo);
  if (comFronteira) return comFronteira[0];
  const colado = PADRAO_COLADO.exec(limpo);
  return colado ? colado[0] : null;
}

// Guarda a primeira e a última letra. Palavra de até 2 letras fica
// totalmente coberta.
export function censurar(palavra: string | null | undefined): string {
  if (!palavra) return "";
  if (palavra.length <= 2) return "*".repeat(palavra.length);
  return palavra[0] + "*".repeat(palavra.length - 2) + palavra[palavra.length - 1];
}

// A recusa de um campo de identidade não pode usar a frase do chat: a pessoa
// precisa saber QUAL campo recusou.
export function recusaDeIdentidade(campo: string, texto: string | null | undefined): string | null {
  const achado = encontrarEmIdentidade(texto);
  return achado ? `${campo} não pode conter "${censurar(achado)}".` : null;
}
