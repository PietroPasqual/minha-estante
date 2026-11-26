import { Directory, File, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";

// ---------- o arquivo sai do app por aqui (Passo 12f, ADR 0042) ----------
// Sem dependência nova de compartilhar: o `expo-file-system` já vinha
// dentro do Expo (autolinking), e o `Share` é do React Native.
//
// - Android: a pessoa escolhe a PASTA (o seletor do sistema, Storage Access
//   Framework), e o arquivo é gravado lá. O `Share` do Android só manda
//   texto, e não arquivo.
// - iOS: o arquivo é gravado no cache do app e vai pela folha do sistema
//   ("Salvar em Arquivos", AirDrop, e-mail…).
//
// O resultado só é "salvo" quando o sistema confirma: a gravação na pasta
// escolhida, ou a folha fechada com uma ação. Fechar a folha sem escolher
// nada, ou desistir do seletor, é "cancelado" — e a tela diz "Nada foi
// salvo" (regra 5).
export type Entrega = "salvo" | "cancelado";

const MIME = "application/json";

// O seletor que a pessoa fecha lança um erro com nome próprio
// (`PickerCancelledException` no Android, `FilePickingCancelledException`
// no iOS). Desistir não é falha.
export function foiCancelado(erro: unknown): boolean {
  if (!erro || typeof erro !== "object") return false;
  const { code, message } = erro as { code?: unknown; message?: unknown };
  return /cancel/i.test(`${String(code ?? "")} ${String(message ?? "")}`);
}

async function noAndroid(nome: string, texto: string): Promise<Entrega> {
  let pasta: Directory;
  try {
    pasta = await Directory.pickDirectoryAsync();
  } catch (erro) {
    if (foiCancelado(erro)) return "cancelado";
    throw erro;
  }
  const arquivo = pasta.createFile(nome, MIME);
  arquivo.write(texto);
  return "salvo";
}

async function noIos(nome: string, texto: string): Promise<Entrega> {
  const arquivo = new File(Paths.cache, nome);
  if (arquivo.exists) arquivo.delete();
  arquivo.create();
  arquivo.write(texto);
  const r = await Share.share({ url: arquivo.uri, title: nome });
  return r.action === Share.sharedAction ? "salvo" : "cancelado";
}

export function entregarArquivo(nome: string, texto: string): Promise<Entrega> {
  return Platform.OS === "android" ? noAndroid(nome, texto) : noIos(nome, texto);
}
