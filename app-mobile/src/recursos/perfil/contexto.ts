import { selecao } from "@/dados/esquema";
import { obterCliente } from "@/dados/supabase";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { LinhaLocal } from "@/recursos/leituras/repositorio";
import type { ClienteDeFotos } from "@/recursos/perfil/fotos";
import type { ClienteDaConta, RespostaDoBanco } from "@/recursos/perfil/conta";
import type { FonteDoPerfil, Resposta } from "@/recursos/perfil/servico";
import { registrar } from "@/seguranca/logger";

// O cliente de verdade atrás da `FonteDoPerfil`. A RLS de `perfis` deixa o
// dono ver e mudar a própria linha (conferida em produção em 02/10); os
// CHECKs do banco aceitam só os 43 nomes no título e no máximo três ids de
// conquista, sem repetir, nas insígnias.
export function fonteDoPerfil(): FonteDoPerfil {
  const cliente = obterCliente();
  return {
    ler: async (userId, colunas) =>
      (await cliente
        .from("perfis")
        .select(colunas)
        .eq("user_id", userId)
        .maybeSingle()) as Resposta,
    gravar: async (userId, campos, colunas) =>
      (await cliente
        .from("perfis")
        .update(campos)
        .eq("user_id", userId)
        .select(colunas)
        .maybeSingle()) as Resposta,
    totais: async (userId, fuso) =>
      (await cliente.rpc("estatisticas_publicas", { alvo: userId, fuso })) as Resposta,
  };
}

// O fuso só muda a "maior maratona" da mesma função, que esta tela não
// usa; vai assim mesmo, como na web, para a resposta ser a mesma.
export function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// Os metadados do login (nome e @nick escolhidos no cadastro).
export async function metadadosDoLogin(): Promise<Record<string, unknown> | null> {
  try {
    const { data } = await obterCliente().auth.getSession();
    return (data.session?.user.user_metadata as Record<string, unknown> | undefined) ?? null;
  } catch (erro) {
    registrar.aviso("não deu para ler os metadados da sessão", erro);
    return null;
  }
}

// O nome da conta mora no metadado do login, como na web.
export async function nomeDaSessao(): Promise<unknown> {
  try {
    const { data } = await obterCliente().auth.getSession();
    return (data.session?.user.user_metadata as Record<string, unknown> | undefined)?.display_name;
  } catch (erro) {
    registrar.aviso("não deu para ler o nome da sessão", erro);
    return null;
  }
}

// ---------- quando a conta nasceu e quando entrou pela última vez ----------
// As duas primeiras caixinhas do alto do Perfil ("Entrou" e "Última vez
// online"), como na web: as duas datas vêm do usuário da sessão, sem
// consulta nova. Só as datas saem daqui — o e-mail e o token, não.
export type DatasDaSessao = { criadaEm: string | null; ultimoAcesso: string | null };

export async function datasDaSessao(): Promise<DatasDaSessao> {
  try {
    const { data } = await obterCliente().auth.getSession();
    const usuario = data.session?.user;
    return {
      criadaEm: usuario?.created_at ?? null,
      ultimoAcesso: usuario?.last_sign_in_at ?? null,
    };
  } catch (erro) {
    registrar.aviso("não deu para ler as datas da sessão", erro);
    return { criadaEm: null, ultimoAcesso: null };
  }
}

// ---------- as leituras com a obra, para o "Lendo agora" ----------
// Os mesmos seis meses que a web carrega (`leiturasRecentes`): a obra do
// capítulo marcado mais recente. Sem as leituras, o bloco ainda responde,
// pela "Lendo" mexida por último.
const SEIS_MESES_MS = 182 * 86_400_000;

export async function leiturasDoPerfil(
  userId: string,
  agora: number = Date.now()
): Promise<LinhaLocal[]> {
  try {
    const repo = await obterRepositorio();
    return await repo.leituras.recentes(userId, new Date(agora - SEIS_MESES_MS).toISOString());
  } catch (erro) {
    registrar.aviso("não deu para ler as leituras do perfil", erro);
    return [];
  }
}

// ---------- o cliente da conta (Passo 16n, ADR 0068) ----------
// Conferir a senha é entrar de novo com ela, como no site
// (`conferirSenha`): a sessão que volta é a mesma conta.
export function clienteDaConta(): ClienteDaConta {
  const cliente = obterCliente();
  return {
    lerConta: async (userId, colunas) =>
      (await cliente
        .from("perfis")
        .select(colunas)
        .eq("user_id", userId)
        .maybeSingle()) as RespostaDoBanco,
    // `upsert`, como o `salvarPerfil` da web: a linha nasce no primeiro salvar.
    // Numa linha que já existe, só as colunas enviadas mudam.
    gravarConta: async (userId, campos, colunas) =>
      (await cliente
        .from("perfis")
        .upsert({ ...campos, user_id: userId }, { onConflict: "user_id" })
        .select(colunas)
        .maybeSingle()) as RespostaDoBanco,
    nickDisponivel: async (nick) => {
      const { data, error } = await cliente.rpc("nick_disponivel", { nick });
      if (error) throw new Error(error.message);
      return data !== false;
    },
    atualizarLogin: (dados) => cliente.auth.updateUser(dados),
    conferirSenha: async (email, senha) => {
      const { error } = await cliente.auth.signInWithPassword({ email, password: senha });
      return !error;
    },
    sairDosOutros: () => cliente.auth.signOut({ scope: "others" }),
  };
}

// ---------- as molduras de presente (Passo 16o, ADR 0069) ----------
// Toda falha vira lista vazia, como no site: é enfeite, e a grade segue
// com as que se ganham.
export async function cedidasDaConta(userId: string): Promise<string[]> {
  try {
    const { data, error } = await obterCliente()
      .from("molduras_cedidas")
      .select(selecao("molduras_cedidas", "proprias"))
      .eq("user_id", userId);
    if (error || !Array.isArray(data)) return [];
    return (data as unknown as { moldura?: unknown }[])
      .map((l) => l.moldura)
      .filter((m): m is string => typeof m === "string");
  } catch (erro) {
    registrar.aviso("não deu para ler as molduras de presente", erro);
    return [];
  }
}

// ---------- o cliente das fotos (Storage + a linha de `perfis`) ----------
// `update` e não `upsert`: a linha já existe (`garantirPerfil`), e a foto não
// pode criar perfil sem nome.
export function clienteDeFotos(): ClienteDeFotos {
  const cliente = obterCliente();
  return {
    lerBytes: async (uri) => (await fetch(uri)).arrayBuffer(),
    enviar: async (balde, caminho, bytes, tipo) =>
      cliente.storage
        .from(balde)
        .upload(caminho, bytes, { cacheControl: "3600", upsert: false, contentType: tipo }),
    urlPublica: (balde, caminho) =>
      cliente.storage.from(balde).getPublicUrl(caminho).data.publicUrl,
    listar: async (balde, pasta) => {
      const { data } = await cliente.storage.from(balde).list(pasta);
      return (data ?? []).map((f) => f.name);
    },
    remover: (balde, caminhos) => cliente.storage.from(balde).remove(caminhos),
    gravar: async (userId, campo, url) =>
      (await cliente
        .from("perfis")
        .update({ [campo]: url })
        .eq("user_id", userId)
        .select("user_id")
        .maybeSingle()) as { error: { code?: string } | null; data: unknown },
  };
}

// O banner não faz parte do `PerfilDaTela`; a tela de personalizar o lê daqui.
export async function lerBanner(userId: string): Promise<string | null> {
  try {
    const { data } = await obterCliente()
      .from("perfis")
      .select("banner_url")
      .eq("user_id", userId)
      .maybeSingle();
    const u = (data as { banner_url?: unknown } | null)?.banner_url;
    return typeof u === "string" && u.startsWith("https://") ? u : null;
  } catch {
    return null;
  }
}
