import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, cores, espaco, familias, raio, tipografia, type Paleta } from "@/design/tokens";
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
                borderWidth: borda.padrao,
                borderColor: marcada ? cor.red : cor.ink,
                borderRadius: raio.medio,
                overflow: "hidden",
              }}
            >
              {({ pressed }) => (
                <View
                  testID={`fundo-do-tema-${opcao}`}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: espaco.padrao,
                    paddingHorizontal: espaco.padrao,
                    paddingVertical: espaco.apertado,
                    backgroundColor: marcada
                      ? tom(cor.red, 0.1)
                      : pressed
                        ? cor.surface2
                        : cor.surface,
                  }}
                >
                  <MiniaturaDeTema opcao={opcao} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: familias.corpoBold,
                        fontSize: 15,
                        color: cor.ink,
                      }}
                    >
                      {titulo}
                    </Text>
                    <Text style={fraco}>{dica}</Text>
                  </View>
                  <MarcaDeRadio marcada={marcada} />
                </View>
              )}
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

// O círculo do rádio: a escolha não fica dita só pela cor da borda, que no
// escuro (o tom do vermelho sobre a superfície) mal se distinguia das outras.
// Desenho só: quem lê a tela já ouve "marcado" pelo `accessibilityState`.
function MarcaDeRadio({ marcada }: { marcada: boolean }) {
  const { cor } = useTema();
  return (
    <View
      testID={marcada ? "radio-marcado" : "radio-vazio"}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: 22,
        height: 22,
        borderRadius: raio.redondo,
        borderWidth: borda.padrao,
        borderColor: marcada ? cor.red : cor.ink,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {marcada ? (
        <View
          style={{ width: 10, height: 10, borderRadius: raio.redondo, backgroundColor: cor.red }}
        />
      ) : null}
    </View>
  );
}

function MeiaMiniatura({
  paleta,
  testID,
  estreita,
}: {
  paleta: Paleta;
  testID: string;
  estreita: boolean;
}) {
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: paleta.paper }}>
      <View style={{ height: 6, backgroundColor: paleta.red }} />
      <View
        style={{
          flex: 1,
          paddingHorizontal: estreita ? 3 : 5,
          paddingVertical: 5,
          gap: 4,
        }}
      >
        {[0, 1].map((i) => (
          <View
            key={i}
            style={{
              flex: 1,
              borderWidth: borda.fina,
              borderColor: paleta.ink,
              borderRadius: 2,
              backgroundColor: paleta.surface,
              justifyContent: "center",
              paddingHorizontal: estreita ? 2 : 3,
            }}
          >
            <View style={{ height: 2, width: "70%", backgroundColor: paleta.ink }} />
          </View>
        ))}
      </View>
    </View>
  );
}

function MiniaturaDeTema({ opcao }: { opcao: EscolhaDeTema }) {
  const { cor } = useTema();
  return (
    <View
      testID={`miniatura-${opcao}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 44,
        height: 44,
        flexDirection: "row",
        borderWidth: borda.fina,
        borderColor: cor.contorno,
        borderRadius: raio.pequeno,
        overflow: "hidden",
      }}
    >
      {opcao === "escuro" ? null : (
        <MeiaMiniatura
          paleta={cores.claro}
          testID={`miniatura-${opcao}-claro`}
          estreita={opcao === "sistema"}
        />
      )}
      {opcao === "sistema" ? (
        <View
          testID="miniatura-sistema-divisa"
          style={{ width: borda.fina, backgroundColor: cor.contorno }}
        />
      ) : null}
      {opcao === "claro" ? null : (
        <MeiaMiniatura
          paleta={cores.escuro}
          testID={`miniatura-${opcao}-escuro`}
          estreita={opcao === "sistema"}
        />
      )}
    </View>
  );
}
