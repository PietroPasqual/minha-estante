import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Cartao } from "@/componentes/Cartao";
import { Interruptor } from "@/componentes/Interruptor";
import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { cronometroEmCena } from "@/nucleo/cronometroEmCena";
import {
  formatarDuracao,
  restanteDoTimer,
  type EstadoDaSessao,
  type Timer,
} from "@/nucleo/sessaoLeitura";

// ---------- um cartão, dois cronômetros (ADR 0085) ----------
// O mesmo desenho do `ConfigurarTimer` da web: o limite de leitura (o Foco)
// e o cronômetro de pausa continuam independentes na máquina de estados,
// mas a tela mostra UM cartão `[ Foco | Pausa ]`. Eram dois caixotes
// empilhados, com os mesmos botões, ocupando a tela mesmo quando ninguém
// tinha ligado alarme nenhum.
//
// Parado, o cartão é compacto: a escolha do modo, os valores rápidos e o
// "Outro", que mostra o campo só a quem pede. Correndo, ele é a contagem
// grande, a barra que esvazia na cor do modo (vermelho é leitura, azul é
// pausa — os tokens dos status) e Pausar, +5 min e Cancelar. Quando o foco
// acaba, o passo seguinte está a um toque: a pausa de 5 min, ou mais 5 de
// leitura.
export const RAPIDOS = { foco: [15, 25, 45], pausa: [5, 10, 15] } as const;
export type ModoDoCronometro = keyof typeof RAPIDOS;

const TITULO: Record<ModoDoCronometro, string> = { foco: "Foco", pausa: "Pausa" };

export function Botao({
  rotulo,
  aoTocar,
  perigo = false,
  principal = false,
  dica,
  rotuloAcessivel,
  cor: corDoContorno,
  desligado = false,
}: {
  rotulo: string;
  aoTocar: () => void;
  perigo?: boolean;
  principal?: boolean;
  dica?: string;
  // Quando o texto da tela não basta fora de contexto ("Trocar").
  rotuloAcessivel?: string;
  // O contorno e a letra de um botão secundário que fala de um modo (o
  // azul da pausa), sem virar o botão principal.
  cor?: string;
  // "Salvar" sem nada mudado: o botão continua no lugar, apagado, e o
  // leitor de tela diz que está desligado.
  desligado?: boolean;
}) {
  const { cor } = useTema();
  // O botão principal é o `.btn.primary` do Steely: vermelho cheio, canto
  // de 12, sem contorno. O secundário é a superfície com a linha fina, e o
  // de perigo fica no contorno vermelho, para não se confundir com o
  // principal (Passo 16b, ADR 0057; ADR 0062).
  const cheio = principal && !perigo && !desligado;
  const fundo = desligado ? cor.disabledBg : cheio ? cor.red : cor.surface;
  const tinta = desligado
    ? cor.muted
    : cheio
      ? cor.sobreRed
      : perigo
        ? cor.red
        : (corDoContorno ?? cor.ink);
  const contorno = desligado
    ? cor.contorno
    : perigo || principal
      ? cor.red
      : (corDoContorno ?? cor.ink);
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      accessibilityHint={dica}
      accessibilityState={desligado ? { disabled: true } : undefined}
      style={{
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: borda.padrao,
        borderColor: contorno,
        borderRadius: raio.medio,
        paddingHorizontal: espaco.folgado,
        backgroundColor: fundo,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 15,
          color: tinta,
          textAlign: "center",
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

export type AcoesDoCronometro = {
  iniciar: (modo: ModoDoCronometro, minutos: number | string) => Promise<boolean>;
  pausar: (modo: ModoDoCronometro) => void;
  retomar: (modo: ModoDoCronometro) => void;
  acrescentar: (modo: ModoDoCronometro) => void;
  cancelar: (modo: ModoDoCronometro) => void;
};

type SessaoDoCronometro = {
  estado: EstadoDaSessao;
  limiteLeitura: Timer;
  cronometroPausa: Timer;
};

// O horário do fim, na hora do aparelho: "termina 14:32".
const HORA = (instante: number) => {
  const d = new Date(instante);
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dois(d.getHours())}:${dois(d.getMinutes())}`;
};

export function CronometroDaSessao({
  sessao,
  agora,
  acoes,
}: {
  sessao: SessaoDoCronometro;
  agora: number;
  acoes: AcoesDoCronometro;
}) {
  const { cor } = useTema();
  const [escolhido, setEscolhido] = useState<ModoDoCronometro>("foco");
  const [outro, setOutro] = useState(false);
  const [personalizado, setPersonalizado] = useState("");

  const cena = cronometroEmCena(sessao);
  const corDoModo = (modo: ModoDoCronometro) => (modo === "pausa" ? cor.blue : cor.red);

  if (cena && !cena.terminou) {
    const { modo, timer } = cena;
    const titulo = TITULO[modo];
    const restante = restanteDoTimer(timer, agora);
    const tempo = formatarDuracao(restante);
    const pausado = timer.estado === "pausado";
    const fracao = timer.duracaoMs > 0 ? Math.min(1, Math.max(0, restante / timer.duracaoMs)) : 0;
    return (
      <Cartao>
        <View style={{ height: 4, backgroundColor: corDoModo(modo) }} />
        <View testID="cronometro-correndo" style={{ padding: espaco.folgado, gap: espaco.padrao }}>
          <View
            style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
          >
            <Text
              style={{
                fontFamily: familias.corpoExtrabold,
                fontSize: 13,
                letterSpacing: 0.6,
                textTransform: "uppercase",
                color: cor.ink,
              }}
            >
              {titulo}
            </Text>
            {/* Pausado, o fim andaria junto com a pausa: seria uma promessa falsa. */}
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 12, color: cor.muted }}>
              {pausado ? "em pausa" : restante > 0 ? `termina ${HORA(agora + restante)}` : ""}
            </Text>
          </View>
          <Text
            accessibilityRole="timer"
            accessibilityLabel={`${titulo}: ${tempo}${pausado ? ", pausado" : ""}`}
            style={{
              fontFamily: familias.contador,
              fontSize: 44,
              lineHeight: 52,
              color: pausado ? cor.muted : cor.ink,
              fontVariant: ["tabular-nums"],
            }}
          >
            {tempo}
          </Text>
          {/* A barra esvazia com o tempo. É desenho: o número acima já diz o
              quanto falta a quem lê pela tela. */}
          <View
            testID="barra-do-cronometro"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              height: 8,
              borderRadius: raio.pequeno,
              borderWidth: borda.fina,
              borderColor: cor.ink,
              backgroundColor: cor.surface2,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${Math.round(fracao * 1000) / 10}%`,
                height: "100%",
                backgroundColor: corDoModo(modo),
              }}
            />
          </View>
          <View style={{ flexDirection: "row", gap: espaco.apertado }}>
            <View style={{ flex: 1 }}>
              <Botao
                rotulo={pausado ? "Retomar" : "Pausar"}
                aoTocar={() => (pausado ? acoes.retomar(modo) : acoes.pausar(modo))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Botao rotulo="+5 min" aoTocar={() => acoes.acrescentar(modo)} />
            </View>
            <View style={{ flex: 1 }}>
              <Botao rotulo="Cancelar" perigo aoTocar={() => acoes.cancelar(modo)} />
            </View>
          </View>
        </View>
      </Cartao>
    );
  }

  const modo = escolhido;
  const titulo = TITULO[modo];
  const comecarPersonalizado = () => {
    if (!Number(personalizado)) return;
    void acoes.iniciar(modo, personalizado).then((ok) => {
      if (!ok) return;
      setPersonalizado("");
      setOutro(false);
    });
  };

  return (
    <Cartao>
      <View style={{ height: 4, backgroundColor: corDoModo(modo) }} />
      <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
        {cena?.terminou && cena.modo === "foco" ? (
          <View style={{ gap: espaco.apertado }}>
            <Text
              accessibilityRole="text"
              accessibilityLiveRegion="polite"
              style={{ fontFamily: familias.corpoBold, color: cor.ink }}
            >
              Tempo de foco concluído.
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
              <View style={{ flexGrow: 1, flexBasis: 140 }}>
                <Botao
                  rotulo="Fazer pausa de 5 min"
                  cor={cor.blue}
                  aoTocar={() => void acoes.iniciar("pausa", 5)}
                />
              </View>
              <View style={{ flexGrow: 1, flexBasis: 140 }}>
                <Botao rotulo="+5 min de leitura" aoTocar={() => void acoes.iniciar("foco", 5)} />
              </View>
            </View>
          </View>
        ) : null}
        {cena?.terminou && cena.modo === "pausa" ? (
          <Text
            accessibilityRole="text"
            accessibilityLiveRegion="polite"
            style={{ fontFamily: familias.corpoBold, color: cor.ink }}
          >
            Pausa concluída. Volte quando estiver pronto.
          </Text>
        ) : null}

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Tipo de cronômetro"
          style={{
            flexDirection: "row",
            alignSelf: "flex-start",
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.medio,
            padding: 3,
            gap: 3,
            backgroundColor: cor.surface,
          }}
        >
          {(Object.keys(RAPIDOS) as ModoDoCronometro[]).map((opcao) => {
            const marcado = opcao === modo;
            return (
              <Pressable
                key={opcao}
                onPress={() => {
                  setEscolhido(opcao);
                  setOutro(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: marcado }}
                accessibilityLabel={TITULO[opcao]}
                style={{
                  minHeight: 38,
                  minWidth: 72,
                  justifyContent: "center",
                  alignItems: "center",
                  paddingHorizontal: espaco.padrao,
                  borderRadius: raio.pequeno,
                  backgroundColor: marcado ? cor.ink : "transparent",
                }}
              >
                <Text
                  style={{
                    fontFamily: familias.corpoExtrabold,
                    fontSize: 13,
                    letterSpacing: 0.6,
                    textTransform: "uppercase",
                    color: marcado ? cor.paper : cor.ink,
                  }}
                >
                  {TITULO[opcao]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: "row", gap: 6 }}>
          {RAPIDOS[modo].map((minutos) => (
            <Pressable
              key={minutos}
              onPress={() => void acoes.iniciar(modo, minutos)}
              accessibilityRole="button"
              accessibilityLabel={`${minutos} min`}
              accessibilityHint={`Começa ${modo === "pausa" ? "uma pausa" : "um foco"} de ${minutos} minutos`}
              style={({ pressed }) => estiloDoChip(cor, pressed)}
            >
              <Text style={textoDoChip(cor)}>{`${minutos} min`}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setOutro((aberto) => !aberto)}
            accessibilityRole="button"
            accessibilityLabel="Outro"
            accessibilityHint="Escolher os minutos"
            accessibilityState={{ expanded: outro }}
            style={({ pressed }) => [
              estiloDoChip(cor, pressed),
              outro
                ? { borderColor: corDoModo(modo), backgroundColor: tom(corDoModo(modo), 0.1) }
                : null,
            ]}
          >
            <Text style={textoDoChip(cor)}>Outro</Text>
          </Pressable>
        </View>

        {outro ? (
          <View style={{ flexDirection: "row", gap: espaco.apertado, alignItems: "center" }}>
            <TextInput
              value={personalizado}
              onChangeText={setPersonalizado}
              keyboardType="number-pad"
              placeholder="min"
              placeholderTextColor={cor.muted}
              accessibilityLabel={`${titulo}: minutos personalizados, até 720`}
              maxLength={3}
              autoFocus
              returnKeyType="go"
              onSubmitEditing={comecarPersonalizado}
              style={{
                minHeight: 44,
                width: 88,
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
            <Botao rotulo="Iniciar" aoTocar={comecarPersonalizado} />
          </View>
        ) : null}
      </View>
    </Cartao>
  );
}

// Os valores rápidos: quatro numa fileira só, do mesmo tamanho, em
// qualquer largura de telefone.
const estiloDoChip = (cor: ReturnType<typeof useTema>["cor"], pressionado: boolean) => ({
  flex: 1,
  minHeight: 44,
  justifyContent: "center" as const,
  alignItems: "center" as const,
  borderWidth: borda.padrao,
  borderColor: cor.ink,
  borderRadius: raio.medio,
  backgroundColor: pressionado ? cor.surface2 : cor.surface,
});
const textoDoChip = (cor: ReturnType<typeof useTema>["cor"]) => ({
  fontFamily: familias.corpoBold,
  fontSize: 14,
  color: cor.ink,
});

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
      <Interruptor value={valor} onValueChange={aoMudar} accessibilityLabel={rotulo} />
    </View>
  );
}

// ---------- as preferências saem da tela e vão para a engrenagem ----------
// "Ao terminar" eram três interruptores fixos no pé da aba Ler, abaixo de
// tudo, mesmo para quem nunca os muda. Agora moram numa folha que a
// engrenagem do topo abre — a mesma ideia do ⚙ da web.
export type PreferenciasDaSessao = { som: boolean; vibrar: boolean; telaAcesa: boolean };

export function FolhaDePreferencias({
  visivel,
  preferencias,
  aoMudar,
  aoFechar,
}: {
  visivel: boolean;
  preferencias: PreferenciasDaSessao;
  aoMudar: (chave: keyof PreferenciasDaSessao, valor: boolean) => void;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  const insercoes = useSafeAreaInsets();
  const movimentoReduzido = useMovimentoReduzido();
  return (
    <Modal
      visible={visivel}
      transparent
      animationType={entradaDaFolha(movimentoReduzido)}
      onRequestClose={aoFechar}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          onPress={aoFechar}
          accessibilityRole="button"
          accessibilityLabel="Fechar as preferências"
          style={StyleSheet.absoluteFill}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.veu }]} />
        </Pressable>
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: cor.paper,
            borderTopWidth: borda.enfase,
            borderColor: cor.ink,
            borderTopLeftRadius: raio.grande,
            borderTopRightRadius: raio.grande,
            padding: espaco.folgado,
            paddingBottom: insercoes.bottom + espaco.folgado,
            gap: espaco.respiro,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: tipografia.secao.familia,
              fontSize: tipografia.secao.tamanho,
              color: cor.ink,
            }}
          >
            Preferências da sessão
          </Text>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            Ao terminar um cronômetro, e enquanto você lê. Ficam neste aparelho.
          </Text>
          <Preferencia
            rotulo="Tocar som"
            valor={preferencias.som}
            aoMudar={(v) => aoMudar("som", v)}
          />
          <Preferencia
            rotulo="Vibrar"
            valor={preferencias.vibrar}
            aoMudar={(v) => aoMudar("vibrar", v)}
          />
          <Preferencia
            rotulo="Manter a tela acesa"
            valor={preferencias.telaAcesa}
            aoMudar={(v) => aoMudar("telaAcesa", v)}
          />
          <View style={{ marginTop: espaco.apertado }}>
            <Botao rotulo="Pronto" aoTocar={aoFechar} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
