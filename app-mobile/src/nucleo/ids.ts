// ---------- todo id que sobe é UUID, e isso é contrato do banco ----------
// `obras.id`, `leituras.id` e `atividades.id` são `uuid` no Postgres. Um id
// que não é UUID volta 22P02 ("invalid input syntax"), que a fila classifica
// como erro de VALIDAÇÃO — permanente: a operação vai para a quarentena na
// primeira tentativa, sem nunca ter chance de dar certo.
//
// Foi exatamente o que acontecia: o repositório nascia com
// `Math.random().toString(36)` como gerador, e todo `+1` feito no app subia
// a leitura com um id como "k2j3h4g5". O dublê de servidor dos testes aceita
// qualquer texto, o Postgres não — e o app nunca tinha falado com um.
//
// O id nascer no aparelho é também o que faz o reenvio de um insert cair na
// chave primária (23505, "duplicata é sucesso") em vez de criar a mesma obra
// duas vezes quando só a resposta se perdeu.
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ehUuid = (valor: unknown): valor is string =>
  typeof valor === "string" && UUID.test(valor);

export const PREFIXO_TEMPORARIO = "tmp_";

// O id real de um temporário é o que vem depois do prefixo — quando o que
// vem depois é um UUID. É isso que torna o remapeamento DEDUTÍVEL: sabendo
// só o `tmp_`, qualquer parte do app sabe qual id a obra tem no servidor,
// sem depender de uma resposta que pode ter se perdido.
//
// Sem o prefixo, um UUID puro também vale: é o comportamento que o
// `enviar.ts` sempre teve, e mudar isso de passagem não é deste passo.
export function idRealDe(temporario: string | null | undefined): string | null {
  if (!temporario) return null;
  const resto = temporario.startsWith(PREFIXO_TEMPORARIO)
    ? temporario.slice(PREFIXO_TEMPORARIO.length)
    : temporario;
  return ehUuid(resto) ? resto : null;
}
