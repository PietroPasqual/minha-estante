import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { Platform } from "react-native";

import { registrar } from "@/seguranca/logger";

// ---------- ler a arte guardada no pacote do app ----------
// Os `.gz` das molduras são assets: no aparelho, o expo-asset os copia
// para um arquivo e o expo-file-system os lê em base64; na web (a prévia),
// eles são um endereço do próprio servidor. A leitura de cada arquivo
// acontece uma vez por abertura do app — a promessa fica guardada, como a
// conexão do banco (ADR 0063).
const lidos = new Map<number, Promise<string | null>>();

function base64DeBytes(bytes: Uint8Array): string {
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

async function ler(modulo: number): Promise<string> {
  const asset = Asset.fromModule(modulo);
  if (Platform.OS === "web") {
    const resposta = await fetch(asset.uri);
    if (!resposta.ok) throw new Error(`a arte respondeu ${resposta.status}`);
    return base64DeBytes(new Uint8Array(await resposta.arrayBuffer()));
  }
  await asset.downloadAsync();
  if (!asset.localUri) throw new Error("a arte não virou arquivo");
  return new File(asset.localUri).base64();
}

// `null` quando não deu: a moldura é enfeite, e o avatar segue sem ela.
export function lerArte(modulo: number): Promise<string | null> {
  let lido = lidos.get(modulo);
  if (!lido) {
    lido = ler(modulo).catch((erro: unknown) => {
      registrar.aviso("não deu para ler a arte da moldura", erro);
      lidos.delete(modulo);
      return null;
    });
    lidos.set(modulo, lido);
  }
  return lido;
}
