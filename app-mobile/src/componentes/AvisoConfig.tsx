import { ScrollView, Text, View } from "react-native";

import { Pilha } from "@/componentes/Marca";
import { useTema } from "@/design/tema";
import { espaco, familias, raio, tipografia } from "@/design/tokens";
import type { Config } from "@/dados/config";

type Props = { config: Extract<Config, { ok: false }> };

export function AvisoConfig({ config }: Props) {
  const { cor } = useTema();

  const linhas = [
    ...config.faltando.map((nome) => ({ nome, motivo: "não definida" })),
    ...config.invalidas.map((nome) => ({ nome, motivo: "com valor inválido" })),
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: cor.paper }}
      contentContainerStyle={{ padding: espaco.secao, gap: espaco.folgado }}
    >
      <View
        style={{ backgroundColor: cor.mastBg, padding: espaco.folgado, borderRadius: raio.medio }}
      >
        <Pilha tamanho={40} />
      </View>

      <Text
        style={{
          fontFamily: familias.display,
          fontSize: tipografia.display.tamanho,
          lineHeight: tipografia.display.entrelinha,
          color: cor.ink,
          textTransform: "uppercase",
        }}
      >
        Falta configurar
      </Text>

      <Text style={{ fontSize: tipografia.corpo.tamanho, lineHeight: 24, color: cor.ink }}>
        O app não consegue falar com o servidor porque a configuração não chegou completa nesta
        build. Nada foi perdido: nenhum dado seu depende disto.
      </Text>

      <View
        style={{
          borderWidth: 2,
          borderColor: cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
          padding: espaco.padrao,
          gap: espaco.apertado,
        }}
      >
        {linhas.map(({ nome, motivo }) => (
          <View key={nome} style={{ gap: 2 }}>
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              {nome}
            </Text>
            <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>{motivo}</Text>
          </View>
        ))}
      </View>

      <Text style={{ fontSize: tipografia.meta.tamanho, lineHeight: 20, color: cor.muted }}>
        Em desenvolvimento: crie um arquivo .env em app-mobile/ com essas variáveis. Em build de
        distribuição: defina-as no perfil do eas.json. Production e Preview são ambientes separados.
      </Text>
    </ScrollView>
  );
}
