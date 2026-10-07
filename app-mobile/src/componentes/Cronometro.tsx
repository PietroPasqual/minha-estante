import { useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { formatarDuracao, restanteDoTimer, type Timer } from "@/nucleo/sessaoLeitura";

// ---------- um controle, dois cronômetros ----------
// O mesmo desenho do `ConfigurarTimer` da web: o limite de leitura e o
// cronômetro de pausa são independentes, mas a interface é uma só —
// valores rápidos, um personalizado, e pausar/retomar/+5/cancelar.
export const RAPIDOS = { leitura: [15, 25, 45], pausa: [5, 10, 15] } as const;

export function Botao({
  rotulo,
  aoTocar,
  perigo = false,
  principal = false,
  dica,
}: {
  rotulo: string;
  aoTocar: () => void;
  perigo?: boolean;
  principal?: boolean;
  dica?: string;
}) {
  const { cor } = useTema();
  // O botão principal é o `.add-btn` do site: vermelho cheio, em caixa
  // alta. O de perigo fica no contorno vermelho, para não se confundir com
  // ele (Passo 16b, ADR 0057).
  const fundo = principal && !perigo ? cor.red : cor.surface;
  const tinta = principal && !perigo ? cor.sobreRed : perigo ? cor.red : cor.ink;
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      style={{
        minHeight: 44,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: borda.padrao,
        borderColor: perigo ? cor.red : cor.ink,
        borderRadius: raio.medio,
        paddingHorizontal: espaco.folgado,
        backgroundColor: fundo,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 14,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          color: tinta,
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

export function PainelDoCronometro({
  titulo,
  tipo,
  timer,
  agora,
  iniciar,
  pausar,
  retomar,
  acrescentar,
  cancelar,
}: {
  titulo: string;
  tipo: keyof typeof RAPIDOS;
  timer: Timer;
  agora: number;
  iniciar: (minutos: number | string) => Promise<boolean>;
  pausar: () => void;
  retomar: () => void;
  acrescentar: () => void;
  cancelar: () => void;
}) {
  const { cor } = useTema();
  const [personalizado, setPersonalizado] = useState("");
  const ativo = timer.estado === "em_andamento" || timer.estado === "pausado";
  const restante = formatarDuracao(restanteDoTimer(timer, agora));
  // Vermelho é leitura e azul é pausa, os mesmos tokens dos status.
  const faixa = tipo === "leitura" ? cor.red : cor.blue;
  const rapidos = RAPIDOS[tipo];

  return (
    <Sombra>
      <View
        style={{
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderTopWidth: 6,
          borderTopColor: faixa,
          borderRadius: raio.medio,
          backgroundColor: cor.surface,
          padding: espaco.padrao,
          gap: espaco.padrao,
        }}
      >
        <View
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 16, color: cor.ink }}>
            {titulo}
          </Text>
          {ativo ? (
            <Text
              accessibilityRole="timer"
              accessibilityLabel={`${titulo}: ${restante}${timer.estado === "pausado" ? ", pausado" : ""}`}
              style={{
                fontFamily: familias.contador,
                fontSize: 28,
                color: cor.ink,
                fontVariant: ["tabular-nums"],
              }}
            >
              {restante}
            </Text>
          ) : null}
        </View>

        {!ativo && timer.estado !== "finalizado" ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            {rapidos.map((minutos) => (
              <Botao
                key={minutos}
                rotulo={`${minutos} min`}
                aoTocar={() => void iniciar(minutos)}
              />
            ))}
            <View style={{ flexDirection: "row", gap: espaco.apertado, alignItems: "center" }}>
              <TextInput
                value={personalizado}
                onChangeText={setPersonalizado}
                keyboardType="number-pad"
                placeholder="min"
                placeholderTextColor={cor.muted}
                accessibilityLabel={`${titulo}: minutos personalizados, até 720`}
                maxLength={3}
                style={{
                  minHeight: 44,
                  minWidth: 64,
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.pequeno,
                  paddingHorizontal: espaco.apertado,
                  fontFamily: familias.corpo,
                  fontSize: tipografia.corpo.tamanho,
                  color: cor.ink,
                  backgroundColor: cor.paper,
                }}
              />
              <Botao
                rotulo="Iniciar"
                aoTocar={() => {
                  if (!Number(personalizado)) return;
                  void iniciar(personalizado).then((ok) => ok && setPersonalizado(""));
                }}
              />
            </View>
          </View>
        ) : null}

        {timer.estado === "finalizado" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
            <Text
              accessibilityRole="text"
              accessibilityLiveRegion="polite"
              style={{ fontFamily: familias.corpoBold, color: cor.ink }}
            >
              Tempo concluído.
            </Text>
            <Botao rotulo="Reiniciar" aoTocar={() => void iniciar(rapidos[0])} />
          </View>
        ) : null}

        {ativo ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            <Botao
              rotulo={timer.estado === "pausado" ? "Retomar" : "Pausar"}
              aoTocar={timer.estado === "pausado" ? retomar : pausar}
            />
            <Botao rotulo="+5 min" aoTocar={acrescentar} />
            <Botao rotulo="Cancelar" aoTocar={cancelar} perigo />
          </View>
        ) : null}
      </View>
    </Sombra>
  );
}

export function Preferencia({
  rotulo,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valor: boolean;
  aoMudar: (v: boolean) => void;
}) {
  const { cor } = useTema();
  return (
    <View
      style={{
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: espaco.padrao,
      }}
    >
      <Text style={{ flex: 1, fontFamily: familias.corpo, fontSize: 15, color: cor.ink }}>
        {rotulo}
      </Text>
      <Switch
        value={valor}
        onValueChange={aoMudar}
        accessibilityLabel={rotulo}
        trackColor={{ true: cor.green, false: cor.surface2 }}
        thumbColor={cor.paper}
      />
    </View>
  );
}
