import Constants from "expo-constants";
import { Stack } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { Marca } from "@/componentes/Marca";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  AVISO_DO_TMDB,
  DOCUMENTOS,
  FONTES_DO_CATALOGO,
  versaoDoApp,
  type Documento,
} from "@/nucleo/sobre";
import { registrar } from "@/seguranca/logger";

// ---------- Sobre (Passo 12k, ADR 0047) ----------
// A versão, os documentos (Termos, Privacidade, suporte) e de onde vêm os
// dados do catálogo. Os documentos abrem no navegador: o texto é do site,
// e a mesma página serve à web, ao app e à loja.
export default function Sobre() {
  const { cor } = useTema();
  const [falhou, setFalhou] = useState<Documento | null>(null);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  const abrir = (d: Documento) => {
    setFalhou(null);
    Linking.openURL(d.url).catch((e: unknown) => {
      registrar.aviso("não deu para abrir um documento do site", e);
      setFalhou(d);
    });
  };

  return (
    <Tela titulo="Sobre" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Sobre" }} />

      <View style={{ alignItems: "center", gap: espaco.apertado, paddingVertical: espaco.padrao }}>
        <Marca />
        <Text style={fraco}>{`Versão ${versaoDoApp(Constants.expoConfig)}`}</Text>
      </View>

      <TituloDeSecao>Documentos</TituloDeSecao>
      <View style={{ gap: espaco.apertado }}>
        {DOCUMENTOS.map((d) => (
          <Pressable
            key={d.chave}
            onPress={() => abrir(d)}
            accessibilityRole="link"
            accessibilityHint="Abre no navegador"
            style={{
              minHeight: 48,
              justifyContent: "center",
              paddingHorizontal: espaco.padrao,
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.pilula,
              backgroundColor: cor.surface,
            }}
          >
            <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.ink }}>
              {d.titulo}
            </Text>
          </Pressable>
        ))}
      </View>
      {falhou ? (
        <Text accessibilityRole="alert" selectable style={{ ...fraco, color: cor.red }}>
          {`Não deu para abrir o navegador. O endereço é ${falhou.url}`}
        </Text>
      ) : null}

      <TituloDeSecao>De onde vêm os dados</TituloDeSecao>
      <Text style={fraco}>
        {`Capas, títulos, sinopses e capítulos do catálogo vêm de: ${FONTES_DO_CATALOGO.join(", ")}.`}
      </Text>
      <Text style={fraco}>{AVISO_DO_TMDB}</Text>
    </Tela>
  );
}
