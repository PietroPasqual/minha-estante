import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { ESCOLHAS_DE_TEMA, ROTULOS_DE_TEMA, type EscolhaDeTema } from "@/nucleo/aparencia";
import { registrar } from "@/seguranca/logger";

// ---------- a Aparência (Passo 12i, ADR 0045) ----------
// O tema: do sistema, claro ou escuro. Muda na hora, sem botão de salvar —
// como na web, a pessoa já está olhando o resultado. É preferência DO
// APARELHO: não sobe, não vai para a conta, e sair ou apagar a conta não
// a leva.
export default function Aparencia() {
  const { cor, escolha, escolher } = useTema();
  const [erro, setErro] = useState<string | null>(null);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  const trocar = (nova: EscolhaDeTema) => {
    if (nova === escolha) return;
    setErro(null);
    escolher(nova).catch((e: unknown) => {
      registrar.aviso("não deu para guardar a escolha do tema", e);
      setErro(
        "O tema mudou, mas não deu para guardar a escolha neste aparelho: ao reabrir, o app volta ao tema anterior."
      );
    });
  };

  return (
    <Tela titulo="Aparência" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Aparência" }} />

      <TituloDeSecao>Tema</TituloDeSecao>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Tema"
        style={{ gap: espaco.apertado }}
      >
        {ESCOLHAS_DE_TEMA.map((opcao) => {
          const marcada = opcao === escolha;
          const { titulo, dica } = ROTULOS_DE_TEMA[opcao];
          return (
            <Pressable
              key={opcao}
              onPress={() => trocar(opcao)}
              accessibilityRole="radio"
              accessibilityState={{ checked: marcada }}
              accessibilityLabel={titulo}
              accessibilityHint={dica}
              style={{
                minHeight: 56,
                justifyContent: "center",
                paddingHorizontal: espaco.padrao,
                paddingVertical: espaco.apertado,
                borderWidth: borda.padrao,
                borderColor: cor.ink,
                borderRadius: raio.pequeno,
                backgroundColor: marcada ? cor.ink : cor.surface,
              }}
            >
              <Text
                style={{
                  fontFamily: familias.corpoExtrabold,
                  fontSize: 15,
                  color: marcada ? cor.paper : cor.ink,
                }}
              >
                {titulo}
              </Text>
              <Text style={{ ...fraco, color: marcada ? cor.paper : cor.muted }}>{dica}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={fraco}>
        A escolha fica neste aparelho. A web e os seus outros aparelhos têm a escolha deles.
      </Text>

      {erro ? (
        <Text accessibilityRole="alert" style={{ ...fraco, color: cor.red }}>
          {erro}
        </Text>
      ) : null}
    </Tela>
  );
}
