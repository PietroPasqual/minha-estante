import { ehAntiga, validarSessaoLeitura, type Sessao } from "@/nucleo/sessaoLeitura";
import type { BancoLocal } from "@/sync/fila";

// ---------- a sessão mora no SQLite, e não na memória ----------
// O prompt exige "instantes absolutos persistidos em SQLite": é o que faz o
// cronômetro estar certo depois de o sistema matar o app ou de o aparelho
// reiniciar. A web usa o localStorage para a mesma coisa.
//
// Uma linha por conta, como a fila e a estante. A sessão de uma conta não
// aparece para outra — e a guarda da tela ainda encerra uma sessão cujo
// `usuarioId` não bate, como a web faz.
//
// As preferências (som e tela acesa) são do APARELHO, e não da conta: são
// sobre este telefone, e não sobre quem lê.
export const ESQUEMA_DA_SESSAO = [
  `create table if not exists sessao_leitura (
     user_id text primary key not null,
     dados text not null
   )`,
  `create table if not exists preferencias_do_aparelho (
     chave text primary key not null,
     valor text not null
   )`,
];

// Som desligado por padrão, como na web ("Som ao terminar" começa
// desmarcado). Vibrar ligado: é o aviso que não incomoda ninguém em volta.
export type Preferencias = { som: boolean; vibrar: boolean; telaAcesa: boolean };

export const PREFERENCIAS_PADRAO: Preferencias = { som: false, vibrar: true, telaAcesa: false };

export function criarRepositorioDaSessao(banco: BancoLocal) {
  async function preparar(): Promise<void> {
    for (const sql of ESQUEMA_DA_SESSAO) await banco.executar(sql);
  }

  // ---------- o que volta do SQLite é conferido, como na web ----------
  // JSON quebrado, forma errada ou idade acima de 7 dias: a linha é
  // apagada e a sessão some. Mais de 24 h: volta, marcada `antiga`, e a
  // tela PERGUNTA antes de retomar.
  async function ler(
    userId: string,
    agora: number
  ): Promise<{ sessao: Sessao | null; antiga: boolean }> {
    const linha = await banco.primeira<{ dados: string }>(
      "select dados from sessao_leitura where user_id = ?",
      [userId]
    );
    if (!linha) return { sessao: null, antiga: false };
    let bruta: unknown = null;
    try {
      bruta = JSON.parse(linha.dados);
    } catch {
      bruta = null;
    }
    const sessao = validarSessaoLeitura(bruta, agora);
    if (!sessao) {
      await gravar(userId, null);
      return { sessao: null, antiga: false };
    }
    return { sessao, antiga: ehAntiga(sessao, agora) };
  }

  async function gravar(userId: string, sessao: Sessao | null): Promise<void> {
    if (!sessao) {
      await banco.executar("delete from sessao_leitura where user_id = ?", [userId]);
      return;
    }
    await banco.executar(
      `insert into sessao_leitura (user_id, dados) values (?, ?)
       on conflict(user_id) do update set dados = excluded.dados`,
      [userId, JSON.stringify(sessao)]
    );
  }

  async function preferencias(): Promise<Preferencias> {
    const linhas = await banco.todas<{ chave: string; valor: string }>(
      "select chave, valor from preferencias_do_aparelho where chave in ('som', 'vibrar', 'telaAcesa')"
    );
    const lidas = Object.fromEntries(linhas.map((l) => [l.chave, l.valor === "1"]));
    return { ...PREFERENCIAS_PADRAO, ...lidas };
  }

  async function mudarPreferencia(chave: keyof Preferencias, valor: boolean): Promise<void> {
    await banco.executar(
      `insert into preferencias_do_aparelho (chave, valor) values (?, ?)
       on conflict(chave) do update set valor = excluded.valor`,
      [chave, valor ? "1" : "0"]
    );
  }

  return { preparar, ler, gravar, preferencias, mudarPreferencia };
}

export type RepositorioDaSessao = ReturnType<typeof criarRepositorioDaSessao>;
