// O retorno da gravação acompanha a persistência, não a atualização otimista.
export const CONFIRMADO = "confirmado";
export const PENDENTE = "pendente";
export const NOTA_NAO_SALVA = "nota-nao-salva";
export const RECUSADO = "recusado";
export const TEMPORARIO = "temporario"; // somente em memória; não sobrevive à aba

export const podePublicarResultado = (resultado) =>
  resultado === CONFIRMADO || resultado === PENDENTE;

export function resumoGravacoes(resultados, verbo = "atualizada") {
  const partes = [];
  const contar = (tipo) => resultados.filter((r) => r === tipo).length;
  const feitas = contar(CONFIRMADO);
  const pendentes = contar(PENDENTE);
  const parciais = contar(NOTA_NAO_SALVA);
  const recusadas = contar(RECUSADO);
  const temporarias = contar(TEMPORARIO);
  if (feitas) partes.push(`${feitas} ${feitas === 1 ? `obra ${verbo}` : `obras ${verbo}s`}`);
  if (pendentes)
    partes.push(
      `${pendentes} ${pendentes === 1 ? "alteração guardada" : "alterações guardadas"} no aparelho, aguardando envio`
    );
  if (parciais)
    partes.push(
      `${parciais} ${parciais === 1 ? "obra salva, mas a anotação não" : "obras salvas, mas as anotações não"}`
    );
  if (recusadas)
    partes.push(`${recusadas} ${recusadas === 1 ? "falha ao salvar" : "falhas ao salvar"}`);
  if (temporarias)
    partes.push(
      `${temporarias} ${temporarias === 1 ? "alteração só nesta aba" : "alterações só nesta aba"}; sem espaço para guardar no aparelho`
    );
  return `${partes.join("; ")}.`;
}
