import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";

// ---------- as peças dos formulários da conta (Passo 16n, ADR 0068) ----------
// O rótulo fica EM CIMA do campo, e não dentro dele: o texto de exemplo
// some quando a pessoa digita, e com ele o nome do que ela está digitando.
// A dica (ou o erro) vem embaixo, ligada ao campo pelo nome acessível.
export function Campo({
  rotulo,
  dica,
  contador,
  ...props
}: TextInputProps & { rotulo: string; dica?: string; contador?: string }) {
  const { cor } = useTema();
  const [focado, setFocado] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 13,
            color: focado ? cor.red : cor.ink,
          }}
        >
          {rotulo}
        </Text>
        {contador ? (
          <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}>
            {contador}
          </Text>
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={rotulo}
        accessibilityHint={dica}
        placeholderTextColor={cor.muted}
        {...props}
        onFocus={(e) => {
          setFocado(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocado(false);
          props.onBlur?.(e);
        }}
        style={{
          minHeight: props.multiline ? 96 : 48,
          borderWidth: borda.padrao,
          borderColor: focado ? cor.red : cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
          paddingHorizontal: espaco.padrao,
          paddingVertical: props.multiline ? espaco.apertado : 0,
          textAlignVertical: props.multiline ? "top" : "center",
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
      {dica ? (
        <Text style={{ fontSize: tipografia.meta.tamanho, lineHeight: 18, color: cor.muted }}>
          {dica}
        </Text>
      ) : null}
    </View>
  );
}

// O botão de ação da tela: cheio (o vermelho do app) ou discreto (só o
// contorno). Ocupado, gira no lugar do texto e continua com nome.
export function BotaoDeAcao({
  rotulo,
  aoTocar,
  ocupado = false,
  desligado = false,
  discreto = false,
}: {
  rotulo: string;
  aoTocar: () => void;
  ocupado?: boolean;
  desligado?: boolean;
  discreto?: boolean;
}) {
  const { cor } = useTema();
  const parado = ocupado || desligado;
  const tinta = discreto ? cor.ink : cor.sobreRed;
  return (
    <Pressable
      onPress={aoTocar}
      disabled={parado}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: parado, busy: ocupado }}
      style={({ pressed }) => ({
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: espaco.padrao,
        borderWidth: borda.padrao,
        borderColor: discreto ? cor.ink : cor.red,
        borderRadius: raio.medio,
        backgroundColor: discreto ? cor.surface : cor.red,
        opacity: desligado ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      {ocupado ? (
        <ActivityIndicator color={tinta} />
      ) : (
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: tinta }}>{rotulo}</Text>
      )}
    </Pressable>
  );
}

// A frase do resultado: o erro com a faixa vermelha e anunciado; o "salvo"
// com a faixa verde.
export function AvisoDoFormulario({ texto, erro }: { texto: string | null; erro: boolean }) {
  const { cor } = useTema();
  if (!texto) return null;
  return (
    <View
      testID="aviso-do-formulario"
      style={{
        flexDirection: "row",
        borderWidth: borda.fina,
        borderColor: erro ? cor.red : cor.contorno,
        borderRadius: raio.pequeno,
        backgroundColor: erro ? cor.msgMineBg : cor.surface2,
        overflow: "hidden",
      }}
    >
      <View
        testID="faixa-do-aviso-do-formulario"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 4, backgroundColor: erro ? cor.red : cor.green }}
      />
      <Text
        accessibilityRole={erro ? "alert" : "text"}
        accessibilityLiveRegion="polite"
        style={{
          flex: 1,
          paddingHorizontal: espaco.padrao,
          paddingVertical: espaco.apertado,
          fontFamily: familias.corpoSemibold,
          fontSize: tipografia.meta.tamanho,
          lineHeight: 20,
          color: cor.ink,
        }}
      >
        {texto}
      </Text>
    </View>
  );
}
