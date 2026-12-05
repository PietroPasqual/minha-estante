import { Switch, type SwitchProps } from "react-native";

import { useTema } from "@/design/tema";

// ---------- o interruptor (o `.interruptor` do site) ----------
// Desligado: o trilho na `contorno` e a bolinha na tinta, como o trilho e a
// bolinha de tinta do site. Antes, o trilho era a `surface2` (some no papel
// do claro) e a bolinha era o papel (some no fundo do escuro): desligado,
// o interruptor não aparecia. Ligado: o trilho no vermelho, porque ligado é
// estado (ADR 0058), e a bolinha na cor que se lê sobre o vermelho. Uma
// regra só para o Ler, a estante pública e a Privacidade, que tinham três.
export type PropsDoInterruptor = Omit<
  SwitchProps,
  "trackColor" | "thumbColor" | "ios_backgroundColor"
>;

export function Interruptor({ value, ...props }: PropsDoInterruptor) {
  const { cor } = useTema();
  return (
    <Switch
      {...props}
      value={value}
      trackColor={{ false: cor.contorno, true: cor.red }}
      thumbColor={value ? cor.sobreRed : cor.ink}
      ios_backgroundColor={cor.contorno}
    />
  );
}
