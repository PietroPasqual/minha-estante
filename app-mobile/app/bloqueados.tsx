import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Confirmacao } from "@/componentes/Confirmacao";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { fonteDosBloqueios } from "@/recursos/bloqueios/contexto";
import {
  FalhaDosBloqueios,
  desbloquear,
  fraseDoDesbloqueio,
  meusBloqueios,
  rotuloDoBloqueado,
  type Bloqueado,
} from "@/recursos/bloqueios/servico";
import { registrar } from "@/seguranca/logger";

// ---------- Bloqueados (Passo 12j, ADR 0046) ----------
// Quem a pessoa bloqueou, e o botão de desbloquear. Lê só do servidor: o
// bloqueio é uma relação entre duas contas, e não uma preferência deste
// aparelho.
type Aviso = { texto: string; erro: boolean };

export default function Bloqueados() {
  const { cor } = useTema();
  const userId = useUserId();
  const [lista, setLista] = useState<Bloqueado[] | null>(null);
  const [falhou, setFalhou] = useState<string | null>(null);
  const [soltando, setSoltando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [perguntando, setPerguntando] = useState<Bloqueado | null>(null);
  // A trava é uma referência (ADR 0041): a confirmação guarda o fecho de
  // quando abriu, e dois toques não podem mandar dois pedidos.
  const emCurso = useRef(false);

  const carregar = useCallback(() => {
    if (!userId) return undefined;
    let viva = true;
    void meusBloqueios(fonteDosBloqueios(), userId)
      .then((l) => {
        if (!viva) return;
        setLista(l);
        setFalhou(null);
      })
      .catch((e: unknown) => {
        registrar.aviso("não deu para ler os bloqueios", e);
        if (viva) {
          setFalhou(
            e instanceof FalhaDosBloqueios ? e.message : "Não deu para ler quem você bloqueou."
          );
        }
      });
    return () => {
      viva = false;
    };
  }, [userId]);
  useFocusEffect(carregar);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  const soltar = async (b: Bloqueado) => {
    if (!userId || emCurso.current) return;
    emCurso.current = true;
    setSoltando(b.id);
    setAviso(null);
    try {
      const r = await desbloquear(fonteDosBloqueios(), userId, b.id);
      setLista((atual) => (atual ?? []).filter((x) => x.id !== b.id));
      setAviso({ texto: fraseDoDesbloqueio(r), erro: false });
    } catch (e) {
      registrar.aviso("não deu para desbloquear", e);
      setAviso({
        texto:
          e instanceof FalhaDosBloqueios ? e.message : "Não deu para desbloquear. Tente de novo.",
        erro: true,
      });
    } finally {
      emCurso.current = false;
      setSoltando(null);
    }
  };

  // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
  const confirmar = (b: Bloqueado) => {
    if (emCurso.current) return;
    setPerguntando(b);
  };

  return (
    <Tela titulo="Bloqueados" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Bloqueados" }} />

      <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}>
        Quem você bloqueou não vê o seu perfil, a sua estante nem as suas publicações, e você não vê
        os dela. É por aqui que se desfaz.
      </Text>

      <TituloDeSecao>Quem você bloqueou</TituloDeSecao>

      {falhou ? (
        <View style={{ gap: espaco.apertado }}>
          <Text accessibilityRole="alert" style={{ ...fraco, color: cor.red }}>
            {falhou}
          </Text>
          <Pressable
            onPress={() => {
              setFalhou(null);
              carregar();
            }}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              Tentar de novo
            </Text>
          </Pressable>
        </View>
      ) : lista === null ? (
        <ActivityIndicator color={cor.ink} accessibilityLabel="Carregando os bloqueios" />
      ) : lista.length === 0 ? (
        <Text style={fraco}>Você não bloqueou ninguém.</Text>
      ) : (
        <View style={{ gap: espaco.apertado }}>
          {lista.map((b) => {
            const { nome, detalhe } = rotuloDoBloqueado(b);
            const ocupado = soltando === b.id;
            return (
              <View
                key={b.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: espaco.apertado,
                  padding: espaco.padrao,
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.pequeno,
                  backgroundColor: cor.surface,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
                    {nome}
                  </Text>
                  <Text style={fraco}>{detalhe}</Text>
                </View>
                <Pressable
                  onPress={() => confirmar(b)}
                  disabled={ocupado}
                  accessibilityRole="button"
                  accessibilityLabel={`Desbloquear ${detalhe}`}
                  accessibilityState={{ disabled: ocupado }}
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: espaco.padrao,
                    borderWidth: borda.padrao,
                    borderColor: cor.ink,
                    borderRadius: raio.pequeno,
                    backgroundColor: ocupado ? cor.disabledBg : cor.paper,
                  }}
                >
                  <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
                    {ocupado ? "Desbloqueando…" : "Desbloquear"}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {aviso ? (
        <Text
          accessibilityRole={aviso.erro ? "alert" : "text"}
          accessibilityLiveRegion="polite"
          style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
        >
          {aviso.texto}
        </Text>
      ) : null}

      <Text style={fraco}>
        Desbloquear devolve a visibilidade dos dois lados. A amizade e o seguir não voltam.
      </Text>

      <Confirmacao
        visivel={perguntando !== null}
        titulo="Desbloquear esta pessoa?"
        texto="Vocês voltam a se ver. A amizade e o seguir não voltam — e bloquear de novo, por enquanto, só pela web."
        rotuloDaAcao="Desbloquear"
        aoConfirmar={() => {
          const b = perguntando;
          setPerguntando(null);
          if (b) void soltar(b);
        }}
        aoCancelar={() => setPerguntando(null)}
      />
    </Tela>
  );
}
