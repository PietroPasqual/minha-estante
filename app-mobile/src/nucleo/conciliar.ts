import { idRealDe, PREFIXO_TEMPORARIO } from "@/nucleo/ids";
import type { Faixa } from "@/nucleo/volumes";

// ---------- descer a estante sem pisar no que ainda não subiu ----------
// O app só subia: quem já usa a web abria o app com a estante vazia. A
// descida traz a lista do servidor, e esta função decide, obra por obra, o
// que fazer com ela — sem rede e sem banco, para ser testável caso a caso.
//
// O servidor é a verdade, com três exceções, e as três são alteração de
// gente que ainda está a caminho:
//
// 1. Obra com operação PENDENTE na fila fica como está no aparelho. A
//    operação vai subir, e a próxima descida já traz o servidor com ela.
//    Sobrescrever agora desfaria na tela o que a pessoa acabou de fazer.
// 2. Obra `tmp_` que o servidor não tem ainda não subiu (ou a subida foi
//    recusada e está na quarentena): fica. Apagá-la perderia o que a
//    pessoa cadastrou.
// 3. Obra apagada no aparelho com o `delete` ainda na fila não volta.
//
// Operação em QUARENTENA não protege nada: o servidor já a recusou, e
// mostrar a versão recusada seria mostrar um estado que não existe em
// lugar nenhum. A quarentena continua na tela de diagnóstico, onde a
// pessoa pode tentar de novo. A exceção é o `tmp_` (regra 2), porque ali
// não há versão do servidor para mostrar no lugar.
//
// E uma cura: a obra `tmp_<uuid>` cujo `<uuid>` o servidor JÁ tem subiu, e
// o remapeamento se perdeu (o app foi fechado entre o insert e a troca de
// id). Como o id real é dedutível do temporário (nucleo/ids.ts), a descida
// termina a troca que a subida não terminou.

export type ObraDoServidor = {
  id: string;
  name: string;
  chapter: number;
  lastChapter: number | null;
  status: string;
  tipo: string;
  coverUrl: string | null;
  favorite: boolean;
  rating: number | null;
  tags: string[];
  serie: string | null;
  primeiroCapitulo: number | null;
  releituras: string[];
  finalizacoes: string[];
  criadaEm: string | null;
  resenha: string | null;
  resenhaSpoiler: boolean;
  nota: string | null;
  notaPublica: boolean;
  // Editáveis no app desde o Passo 9h (ADR 0034).
  volumes: Faixa[];
  temporada: number | null;
  // O vínculo com o catálogo (ADR 0031).
  midiaId: string | null;
  // lancamento | finalizada | pausada (ADR 0032)
  pubStatus: string | null;
  // Onde a pessoa acompanha (Passo 9h): texto livre, como na web.
  link: string | null;
  atualizadaEm: number;
};

export type Pendencia = {
  tipo: string;
  id: string | null;
  tmp: string | null;
  obraId: string | null;
  quarentena: boolean;
};

export type Plano = {
  remapear: { de: string; para: string }[];
  gravar: ObraDoServidor[];
  apagar: string[];
  // Quantas obras do servidor NÃO foram gravadas por estarem protegidas.
  // Não muda nada no banco; serve ao diagnóstico ("por que não atualizou").
  protegidas: number;
};

// Um id pendente protege também a forma real dele: uma atualização
// enfileirada como `tmp_<uuid>` fala da mesma obra que o servidor chama de
// `<uuid>`.
function comFormaReal(ids: Set<string>): Set<string> {
  const saida = new Set(ids);
  for (const id of ids) {
    const real = idRealDe(id);
    if (real && id.startsWith(PREFIXO_TEMPORARIO)) saida.add(real);
  }
  return saida;
}

export function conciliar(
  servidor: readonly ObraDoServidor[],
  locais: readonly string[],
  pendencias: readonly Pendencia[]
): Plano {
  const vivas = pendencias.filter((p) => !p.quarentena);

  const protegidas = comFormaReal(
    new Set(vivas.flatMap((p) => [p.id, p.tmp, p.obraId]).filter((x): x is string => !!x))
  );
  const apagadasAqui = comFormaReal(
    new Set(vivas.filter((p) => p.tipo === "delete" && p.id).map((p) => p.id as string))
  );

  // Uma obra por id: se o servidor mandar a mesma duas vezes (página que
  // se repetiu), vale a última.
  const doServidor = new Map<string, ObraDoServidor>();
  for (const obra of servidor) doServidor.set(obra.id, obra);

  const aqui = new Set(locais);
  const remapear: Plano["remapear"] = [];
  const agoraReal = new Map<string, string>();
  for (const local of locais) {
    if (!local.startsWith(PREFIXO_TEMPORARIO)) continue;
    const real = idRealDe(local);
    if (!real || !doServidor.has(real) || aqui.has(real)) continue;
    remapear.push({ de: local, para: real });
    agoraReal.set(local, real);
  }
  const presentes = new Set(locais.map((id) => agoraReal.get(id) ?? id));

  const gravar: ObraDoServidor[] = [];
  let protegidasContadas = 0;
  for (const obra of doServidor.values()) {
    if (presentes.has(obra.id)) {
      if (protegidas.has(obra.id)) protegidasContadas += 1;
      else gravar.push(obra);
    } else if (!apagadasAqui.has(obra.id)) {
      gravar.push(obra);
    }
  }

  const apagar: string[] = [];
  for (const local of locais) {
    const id = agoraReal.get(local) ?? local;
    if (doServidor.has(id)) continue;
    if (local.startsWith(PREFIXO_TEMPORARIO)) continue;
    if (protegidas.has(local)) continue;
    apagar.push(local);
  }

  return { remapear, gravar, apagar, protegidas: protegidasContadas };
}
