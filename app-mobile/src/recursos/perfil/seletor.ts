import * as ImagePicker from "expo-image-picker";

import type { ImagemEscolhida } from "@/nucleo/imagem";

export type Origem = "galeria" | "camera";
export type Recorte = [number, number];

// O recorte é do próprio seletor do sistema (`allowsEditing`), e a qualidade
// 0,8 mantém uma foto de celular bem abaixo dos 5 MB.
export type Escolha =
  | { estado: "escolhida"; imagem: ImagemEscolhida }
  | { estado: "cancelada" }
  | { estado: "sem-permissao" };

export async function escolherImagem(origem: Origem, recorte: Recorte): Promise<Escolha> {
  const opcoes: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: recorte,
    quality: 0.8,
  };
  // A galeria usa o seletor de fotos do sistema, que não pede permissão; só a
  // câmera pede.
  if (origem === "camera") {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return { estado: "sem-permissao" };
  }
  const r =
    origem === "camera"
      ? await ImagePicker.launchCameraAsync(opcoes)
      : await ImagePicker.launchImageLibraryAsync(opcoes);
  const a = r.assets?.[0];
  if (r.canceled || !a) return { estado: "cancelada" };
  return {
    estado: "escolhida",
    imagem: { uri: a.uri, tipo: a.mimeType ?? "image/jpeg", tamanho: a.fileSize ?? null },
  };
}
