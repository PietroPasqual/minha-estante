import { Image } from "expo-image";
import { useState } from "react";
import { Text, View } from "react-native";

import { MolduraDoAvatar } from "@/componentes/MolduraDoAvatar";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, familias, raio } from "@/design/tokens";
import type { Aparencia } from "@/recursos/perfil/aparencia";
import { chaveDaArte } from "@/recursos/molduras/desenho";

// ---------- a foto da pessoa, quadradinha, com a moldura do site (Passo 16m, ADR 0067) ----------
// O `Avatar.jsx` do site num lugar só do app: a foto (ou a inicial, sem
// foto) no quadrado de canto curto, e a moldura escolhida por cima.
//
// Com moldura, o contorno some (fica transparente, do mesmo tamanho): é o
// que o site faz, onde a moldura É o contorno — o anel escuro entre a foto
// e o desenho foi o que o dono estranhou lá.
//
// É enfeite: o nome está escrito ao lado, e quem é botão é quem o envolve.
export function Avatar({
  tamanho,
  nome,
  aparencia,
  animar = false,
  mostrarMoldura = true,
  espessura = borda.padrao,
  semFoto,
}: {
  tamanho: number;
  nome: string;
  aparencia: Aparencia | null;
  animar?: boolean;
  mostrarMoldura?: boolean;
  espessura?: number;
  // o que vai no lugar da foto quando não há uma; sem isto, a inicial
  semFoto?: React.ReactNode;
}) {
  const { cor } = useTema();
  const [fotoQueFalhou, setFotoQueFalhou] = useState<string | null>(null);
  const foto = aparencia?.foto && fotoQueFalhou !== aparencia.foto ? aparencia.foto : null;
  const temMoldura = chaveDaArte(aparencia?.moldura) !== null;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: tamanho, height: tamanho }}
    >
      <View
        testID="miolo-do-avatar"
        style={{
          width: tamanho,
          height: tamanho,
          borderRadius: raio.medio,
          borderWidth: espessura,
          borderColor: temMoldura ? "transparent" : tom(cor.red, 0.6),
          backgroundColor: cor.surface2,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {foto ? (
          <Image
            testID="foto-do-avatar"
            source={{ uri: foto }}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={foto}
            transition={0}
            onError={() => setFotoQueFalhou(foto)}
            accessibilityIgnoresInvertColors
            style={{ width: "100%", height: "100%" }}
          />
        ) : semFoto ? (
          semFoto
        ) : (
          <Text
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: tamanho * 0.42,
              color: cor.ink,
            }}
          >
            {Array.from(nome.trim())[0]?.toUpperCase() || "?"}
          </Text>
        )}
      </View>
      {temMoldura && mostrarMoldura ? (
        <MolduraDoAvatar
          id={aparencia?.moldura}
          tamanho={tamanho}
          animar={animar}
          corDaMoldura={aparencia?.corDaMoldura}
          corDestaque={aparencia?.corDestaque}
        />
      ) : null}
    </View>
  );
}
