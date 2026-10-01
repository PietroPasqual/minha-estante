import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { Sombra } from "@/componentes/Sombra";
import { Tela } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { ABAS, fmtChap, tipoDe, type NomeDeAba } from "@/nucleo/tipos";
import { ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

type Modo = "lista" | "lombada";

export default function Estante() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [aba, setAba] = useState<NomeDeAba>("todos");
  const [busca, setBusca] = useState("");
  const [modo, setModo] = useState<Modo>("lista");
  const [obras, setObras] = useState<Obra[]>([]);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    try {
      const repo = await obterRepositorio();
      setObras(await repo.listar(userId, { status: aba, busca }));
    } catch (erro) {
      registrar.erro("não foi possível ler a estante", erro);
    } finally {
      setCarregando(false);
    }
  }, [userId, aba, busca]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // A descida e a troca de id gravam em segundo plano (ver
  // recursos/estante/avisos.ts). Sem ouvir, a estante recém-descida só
  // apareceria no próximo toque de aba ou de busca.
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono === userId) void recarregar();
      }),
    [recarregar, userId]
  );

  const abrir = (obra: Obra) => router.push({ pathname: "/obra/[id]", params: { id: obra.id } });

  const avancar = async (obra: Obra) => {
    if (!userId) return;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      await repo.avancar(userId, obra.id);
      await recarregar();
    } catch (erro) {
      registrar.erro("não foi possível avançar", erro);
    }
  };

  const vazio = useMemo(() => {
    if (carregando) return null;
    if (obras.length > 0) return null;
    if (busca.trim()) return "Nenhuma obra com esse nome nesta aba.";
    if (aba === "favoritos") return "Nenhum favorito marcado ainda.";
    if (aba === "todos") return "Estante vazia. Toque em + Adicionar para pôr a primeira obra.";
    return "Nada por aqui ainda.";
  }, [carregando, obras.length, busca, aba]);

  return (
    <Tela titulo="Estante" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <View
        style={{
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pilula,
          paddingHorizontal: espaco.padrao,
          backgroundColor: cor.surface,
        }}
      >
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar na estante…"
          placeholderTextColor={cor.muted}
          accessibilityLabel="Buscar na estante"
          style={{
            fontFamily: familias.corpo,
            fontSize: tipografia.corpo.tamanho,
            color: cor.ink,
            paddingVertical: espaco.apertado,
          }}
        />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.respiro }}>
        {ABAS.map((a) => {
          const ativa = a.id === aba;
          return (
            <Pressable
              key={a.id}
              onPress={() => {
                void Haptics.selectionAsync();
                setAba(a.id);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: ativa }}
              style={{
                borderWidth: borda.padrao,
                borderColor: cor.ink,
                borderRadius: raio.pilula,
                paddingVertical: 4,
                paddingHorizontal: espaco.padrao,
                backgroundColor: ativa ? cor.ink : cor.surface,
              }}
            >
              <Text
                style={{
                  fontFamily: familias.corpoExtrabold,
                  fontSize: 12,
                  color: ativa ? cor.paper : cor.ink,
                }}
              >
                {a.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {carregando ? "Carregando…" : `${obras.length} ${obras.length === 1 ? "obra" : "obras"}`}
        </Text>
        <Pressable
          onPress={() => router.push("/obra/nova")}
          accessibilityRole="button"
          accessibilityLabel="Adicionar obra à estante"
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pilula,
            backgroundColor: cor.red,
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 12, color: cor.sobreRed }}>
            + Adicionar
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setModo(modo === "lista" ? "lombada" : "lista")}
          accessibilityRole="button"
          accessibilityLabel={modo === "lista" ? "Ver como lombadas" : "Ver como lista"}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 12, color: cor.red }}>
            {modo === "lista" ? "Lombadas" : "Lista"}
          </Text>
        </Pressable>
      </View>

      {vazio ? (
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted, lineHeight: 24 }}>
          {vazio}
        </Text>
      ) : null}

      {modo === "lombada" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
          {obras.map((obra) => (
            <Lombada key={obra.id} obra={obra} aoAbrir={() => abrir(obra)} />
          ))}
        </View>
      ) : (
        <FlatList
          data={obras}
          scrollEnabled={false}
          keyExtractor={(o) => o.id}
          ItemSeparatorComponent={() => <View style={{ height: espaco.padrao }} />}
          renderItem={({ item }) => (
            <Card obra={item} aoAbrir={() => abrir(item)} aoAvancar={() => void avancar(item)} />
          )}
        />
      )}
    </Tela>
  );
}

function Card({
  obra,
  aoAbrir,
  aoAvancar,
}: {
  obra: Obra;
  aoAbrir: () => void;
  aoAvancar: () => void;
}) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);
  const corDoStatus = cor[tokensDeStatus[obra.status].cor];

  return (
    <Sombra>
      <Pressable
        onPress={aoAbrir}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${obra.name}`}
        style={{ flexDirection: "row", padding: espaco.padrao, gap: espaco.padrao }}
      >
        <Capa url={obra.coverUrl} nome={obra.name} largura={44} altura={60} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            numberOfLines={2}
            style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
          >
            {obra.name}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.respiro }}>
            <View
              style={{
                backgroundColor: corDoStatus,
                borderRadius: 4,
                paddingHorizontal: 6,
                paddingVertical: 1,
              }}
            >
              <Text
                style={{
                  fontFamily: familias.corpoExtrabold,
                  fontSize: 9,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                  color: cor.sobreStatus,
                }}
              >
                {tokensDeStatus[obra.status].rotulo}
              </Text>
            </View>
            {obra.favorite ? <Text style={{ color: cor.gold, fontSize: 13 }}>★</Text> : null}
          </View>
          <Text
            style={{
              fontFamily: familias.contador,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
            }}
          >
            {obra.lastChapter
              ? `${fmtChap(obra.chapter)} de ${fmtChap(obra.lastChapter)} ${tipo.unidade}`
              : `${fmtChap(obra.chapter)} ${tipo.unidade}`}
          </Text>
        </View>
        <Pressable
          onPress={aoAvancar}
          accessibilityRole="button"
          accessibilityLabel={`Avançar um ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
          style={{
            alignSelf: "center",
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pequeno,
            backgroundColor: cor.red,
            paddingHorizontal: espaco.padrao,
            paddingVertical: espaco.apertado,
            minWidth: 48,
            minHeight: 44,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.sobreRed }}>+1</Text>
        </Pressable>
      </Pressable>
    </Sombra>
  );
}

// ---------- a lombada ----------
// A assinatura do Passo 2: no modo denso a obra vira uma lombada vertical
// com a cor do status na cabeça. Ela é estreita, então o alvo de toque vem
// da altura — 116 pt passa dos 48 dp do Android com folga. Agora que ela
// abre a tela de detalhe, ela volta a ser um botão para o leitor de tela.
function Lombada({ obra, aoAbrir }: { obra: Obra; aoAbrir: () => void }) {
  const { cor } = useTema();
  const corDoStatus = cor[tokensDeStatus[obra.status].cor];

  return (
    <Pressable
      onPress={aoAbrir}
      accessibilityRole="button"
      accessibilityLabel={`${obra.name}, ${tokensDeStatus[obra.status].rotulo}`}
      style={{
        width: 36,
        height: 116,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: 4,
        backgroundColor: cor.coverBg,
        overflow: "hidden",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: espaco.apertado,
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          backgroundColor: corDoStatus,
        }}
      />
      <Text
        numberOfLines={1}
        style={{
          fontFamily: familias.display,
          fontSize: 12,
          color: cor.ink,
          transform: [{ rotate: "-90deg" }],
          width: 84,
          textAlign: "left",
        }}
      >
        {obra.name}
      </Text>
    </Pressable>
  );
}
