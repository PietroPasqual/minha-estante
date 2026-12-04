import * as SQLite from "expo-sqlite";

export const NOME_DO_BANCO = "estanty.db";

// ---------- uma abertura só, guardada como PROMESSA (Passo 16h, ADR 0063) ----------
// `banco.ts` e `local.ts` guardavam a conexão depois do `await`:
//
//     if (aberto) return aberto;
//     aberto = await SQLite.openDatabaseAsync(NOME_DO_BANCO);
//
// Na abertura do app, a descida, a fila e as telas pedem o banco ao mesmo
// tempo. Todas viam `aberto` vazio, e cada uma abria. No Android, o
// expo-sqlite devolve a MESMA conexão nativa (do cache dele), mas embrulhada
// num objeto JS novo a cada abertura — e só o último ficava guardado. Quando
// o coletor de lixo recolhe um embrulho esquecido, o `NativeDatabase` do
// expo-sqlite fecha o SQLite no `sharedObjectDidRelease` (sem olhar a
// contagem de referências), e a conexão que todo o app usa morre. Dali em
// diante, toda leitura falha até o app ser fechado: foi a Estante com "Não
// foi possível ler", o Perfil no erro, a Obra "fora da estante" e as
// Recomendadas carregando para sempre, no APK de 04/12.
//
// Guardando a promessa, quem chega durante a abertura espera a mesma
// abertura: existe um embrulho só, e ele nunca fica órfão.
let abertura: Promise<SQLite.SQLiteDatabase> | null = null;
let aberturas = 0;

export function abrirConexao(): Promise<SQLite.SQLiteDatabase> {
  if (!abertura) {
    aberturas += 1;
    // Uma falha não vira promessa rejeitada eterna: a próxima chamada tenta.
    abertura = SQLite.openDatabaseAsync(NOME_DO_BANCO).catch((erro: unknown) => {
      abertura = null;
      throw erro;
    });
  }
  return abertura;
}

// Quantas vezes o app pediu ao expo-sqlite para abrir: o teste da corrida
// confere que é uma só.
export const aberturasDaConexao = (): number => aberturas;

// Só para os testes: o módulo começa de novo.
export function esquecerAbertura(): void {
  abertura = null;
  aberturas = 0;
}
