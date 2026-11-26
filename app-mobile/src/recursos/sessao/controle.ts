import { aplicar, maquinaVazia, type Acao, type Maquina, type Passo } from "@/nucleo/sessaoLeitura";
import { planoDeAvisos, type PortaDeAvisos } from "@/recursos/sessao/avisos";
import type { RepositorioDaSessao } from "@/recursos/sessao/repositorio";

// ---------- a sessão de leitura, fora do hook ----------
// Toda ação passa por aqui: aplica a regra (nucleo/sessaoLeitura.ts), grava
// no SQLite se a sessão mudou, e reaplica o plano de avisos. É uma função
// comum, e não um hook, pelo mesmo motivo do sync/doApp.ts: o que mora
// dentro de um hook React nenhum teste alcança.
//
// Gravar e avisar só quando a SESSÃO mudou: o tique de 1 s da tela chama
// `reconciliar` o tempo todo, e quase sempre nada muda — reagendar o aviso
// a cada segundo seria trabalho do sistema por nada.
export function criarControleDaSessao({
  repo,
  avisos,
  usuarioId,
  agora = Date.now,
  nomeDaObra = () => null,
  comSom = () => false,
}: {
  repo: RepositorioDaSessao;
  avisos: PortaDeAvisos;
  usuarioId: string;
  agora?: () => number;
  nomeDaObra?: () => string | null;
  comSom?: () => boolean;
}) {
  let maquina: Maquina = maquinaVazia();
  let permissao: boolean | null = null;

  async function reaplicarAvisos(): Promise<void> {
    await avisos.aplicar(planoDeAvisos(maquina.sessao, agora(), nomeDaObra()), comSom());
  }

  async function despachar(acao: Acao): Promise<Passo> {
    const antes = maquina.sessao;
    const passo = aplicar(maquina, acao, agora(), usuarioId);
    maquina = passo.maquina;
    if (maquina.sessao === antes) return passo;

    await repo.gravar(usuarioId, maquina.sessao);
    // ---------- a permissão é pedida no primeiro cronômetro ----------
    // E não na abertura do app (prompt, Passo 10): é quando o aviso passa
    // a fazer sentido para a pessoa. Uma vez por montagem: se ela negou,
    // perguntar a cada cronômetro seria insistir.
    const comecou =
      (acao.tipo === "iniciarLimiteLeitura" || acao.tipo === "iniciarCronometroPausa") &&
      passo.retorno === true;
    if (comecou && permissao === null) permissao = await avisos.garantirPermissao();
    await reaplicarAvisos();
    return passo;
  }

  // ---------- a volta ----------
  // Lê o que ficou gravado; a validação já reconcilia, então um cronômetro
  // que venceu com o app morto volta "finalizado" — sem aviso na tela, como
  // na web: quem anunciou o fim foi a notificação do sistema, na hora. É o
  // "restauração após kill" do prompt. A guarda de conta é a da web: uma
  // sessão de outro dono não é retomada.
  async function carregar(): Promise<Passo> {
    const lida = await repo.ler(usuarioId, agora());
    if (lida.sessao && lida.sessao.usuarioId !== usuarioId) {
      await repo.gravar(usuarioId, null);
      maquina = maquinaVazia();
    } else {
      maquina = { ...maquinaVazia(), sessao: lida.sessao, antiga: lida.antiga };
    }
    const passo = await despachar({ tipo: "reconciliarCronometrosSessao" });
    // Um aviso que o sistema perdeu (o aparelho reiniciou antes de o
    // `expo-notifications` reagendar, ou a permissão veio depois) é
    // devolvido aqui: a volta reaplica o plano inteiro.
    await reaplicarAvisos();
    return passo;
  }

  return {
    carregar,
    despachar,
    reaplicarAvisos,
    maquina: () => maquina,
    permissao: () => permissao,
  };
}

export type ControleDaSessao = ReturnType<typeof criarControleDaSessao>;
