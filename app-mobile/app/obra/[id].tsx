import * as Haptics from "expo-haptics";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";

import { BotaoFavorito } from "@/componentes/BotaoFavorito";
import { Estrelas } from "@/componentes/Estrelas";
import { Capa } from "@/componentes/Capa";
import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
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
import { alternarArquivo, estaArquivada, tagsVisiveis } from "@/nucleo/filtros";
import { agruparPorDia, interpretarTotal, porExtenso, type DiaDeLeitura } from "@/nucleo/historico";
import { ORDEM_DOS_STATUS, STATUS, fmtChap, tipoDe, type NomeDeStatus } from "@/nucleo/tipos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

export default function DetalheDaObra() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [obra, setObra] = useState<Obra | null>(null);
  const [dias, setDias] = useState<DiaDeLeitura[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    if (!userId || !id) {
      setCarregando(false);
      return;
    }
    try {
      const repo = await obterRepositorio();
      setObra(await repo.porId(userId, id));
      setDias(agruparPorDia(await repo.leituras.todasDaObra(userId, id)));
    } catch (erro) {
      registrar.erro("não foi possível abrir a obra", erro);
    } finally {
      setCarregando(false);
    }
  }, [userId, id]);

  useFocusEffect(
    useCallback(() => {
      void recarregar();
    }, [recarregar])
  );

  const comRepo = async (
    tarefa: (repo: Awaited<ReturnType<typeof obterRepositorio>>) => Promise<unknown>
  ) => {
    if (!userId || !id) return;
    try {
      await tarefa(await obterRepositorio());
      setAviso(null);
      await recarregar();
    } catch (erro) {
      // ---------- o erro é dito na tela (regra 5) ----------
      // Antes ele só ia para o registro, e o toque parecia ter sido
      // ignorado. Recusa de validação traz o motivo pronto (ex.: arquivar
      // uma obra que já tem as 30 tags do limite); o resto, uma frase geral.
      registrar.erro("não foi possível salvar a alteração", erro);
      const motivo = erro instanceof Error && "campo" in erro && erro.message ? erro.message : null;
      setAviso(motivo ?? "Não foi possível salvar a alteração. Tente de novo.");
    }
  };

  const favoritar = () => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo((repo) => repo.mudarCampos(userId as string, id, { favorite: !obra.favorite }));
  };

  // Arquivar é a tag reservada da web (ADR 0027): a obra sai da estante,
  // da Pilha e do Ler, e continua guardada — inclusive as leituras.
  const arquivar = () => {
    if (!obra) return;
    void Haptics.selectionAsync();
    void comRepo((repo) => repo.mudarCampos(userId as string, id, { tags: alternarArquivo(obra) }));
  };

  const mover = (quanto: number) => {
    void Haptics.selectionAsync();
    void comRepo((repo) => repo.avancar(userId as string, id, quanto));
  };

  // ---------- apagar pede confirmação, e diz o que some junto ----------
  // A FK de `leituras` é `on delete cascade`: apagar a obra apaga a história
  // dela. Quem aperta sem saber disso perde o que alimentava a sequência.
  const apagar = () => {
    if (!obra) return;
    Alert.alert(
      `Apagar ${obra.name}?`,
      "A obra e o histórico de leitura dela saem para sempre. As outras obras não mudam.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Apagar",
          style: "destructive",
          onPress: () => {
            void comRepo((repo) => repo.apagar(userId as string, id)).then(() => router.back());
          },
        },
      ]
    );
  };

  if (carregando) return <Tela titulo="Obra" />;

  if (!obra) {
    return (
      <Tela titulo="Obra">
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted, lineHeight: 24 }}>
          Esta obra não está mais na estante deste aparelho.
        </Text>
      </Tela>
    );
  }

  const tipo = tipoDe(obra);

  return (
    <>
      <Stack.Screen options={{ title: obra.name }} />
      <Tela titulo={obra.name} contentContainerStyle={{ paddingBottom: espaco.bloco }}>
        {aviso ? (
          <Pressable
            onPress={() => setAviso(null)}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            accessibilityHint="Toque para fechar o aviso"
            style={{
              borderWidth: borda.padrao,
              borderColor: cor.red,
              borderRadius: raio.pequeno,
              backgroundColor: cor.surface,
              padding: espaco.padrao,
            }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              {aviso}
            </Text>
          </Pressable>
        ) : null}
        <Cabecalho obra={obra} aoFavoritar={favoritar} />

        <Sombra>
          <View style={{ padding: espaco.padrao, gap: espaco.padrao }}>
            <Contador obra={obra} aoMover={mover} />
            <CapituloFinal
              obra={obra}
              aoMudar={(n) =>
                void comRepo((repo) => repo.mudarCampos(userId as string, id, { lastChapter: n }))
              }
            />
          </View>
        </Sombra>

        <TituloDeSecao>Status</TituloDeSecao>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
          {ORDEM_DOS_STATUS.map((nome) => (
            <ChipDeStatus
              key={nome}
              nome={nome}
              ativo={obra.status === nome}
              aoTocar={() => {
                void Haptics.selectionAsync();
                void comRepo((repo) => repo.mudarCampos(userId as string, id, { status: nome }));
              }}
            />
          ))}
        </View>

        <TituloDeSecao>Nota</TituloDeSecao>
        <Estrelas
          nota={obra.rating}
          aoMudar={(nota) => {
            void Haptics.selectionAsync();
            void comRepo((repo) => repo.mudarCampos(userId as string, id, { rating: nota }));
          }}
        />

        <TituloDeSecao>Leituras</TituloDeSecao>
        <Historico dias={dias} unidade={tipo.unidade} />

        <Pressable
          onPress={arquivar}
          accessibilityRole="button"
          accessibilityHint={
            estaArquivada(obra)
              ? "Volta para a estante, a Pilha e o Ler"
              : "Sai da estante, da Pilha e do Ler, e continua guardada"
          }
          style={{
            marginTop: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pequeno,
            paddingVertical: espaco.padrao,
            alignItems: "center",
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
            {estaArquivada(obra) ? "Desarquivar obra" : "Arquivar obra"}
          </Text>
        </Pressable>

        <Pressable
          onPress={apagar}
          accessibilityRole="button"
          style={{
            marginTop: espaco.padrao,
            borderWidth: borda.padrao,
            borderColor: cor.red,
            borderRadius: raio.pequeno,
            paddingVertical: espaco.padrao,
            alignItems: "center",
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.red }}>
            Apagar obra
          </Text>
        </Pressable>
      </Tela>
    </>
  );
}

function Cabecalho({ obra, aoFavoritar }: { obra: Obra; aoFavoritar: () => void }) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);
  // A tag reservada do arquivo nunca aparece como tag: vira o selo abaixo.
  const tags = tagsVisiveis(obra);

  return (
    <View style={{ flexDirection: "row", gap: espaco.padrao }}>
      <Capa url={obra.coverUrl} nome={obra.name} largura={72} altura={100} />
      <View style={{ flex: 1, gap: espaco.respiro }}>
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.ink }}>
          {obra.name}
        </Text>
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {tipo.emoji} {tipo.label}
        </Text>
        {tags.length > 0 ? (
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {tags.join(" · ")}
          </Text>
        ) : null}
        {estaArquivada(obra) ? (
          <Text
            style={{
              alignSelf: "flex-start",
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: tipografia.rotulo.espacamento,
              color: cor.ink,
              backgroundColor: cor.surface2,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
            }}
          >
            ARQUIVADA
          </Text>
        ) : null}
      </View>
      <BotaoFavorito
        nome={obra.name}
        favorita={obra.favorite}
        aoAlternar={aoFavoritar}
        tamanho={26}
      />
    </View>
  );
}

// ---------- o − fica à esquerda do número, e é menor que o + ----------
// Os dois são alvos de 48 dp, mas o + é o gesto de todo dia e o − é o de
// consertar. Dar a eles o mesmo peso visual faz a pessoa errar o que usa
// mais — e errar para baixo custa um capítulo de histórico.
function Contador({ obra, aoMover }: { obra: Obra; aoMover: (n: number) => void }) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
      <Pressable
        onPress={() => aoMover(-1)}
        disabled={obra.chapter <= 0}
        accessibilityRole="button"
        accessibilityState={{ disabled: obra.chapter <= 0 }}
        accessibilityLabel={`Voltar um ${tipo.unidadeLonga.toLowerCase()}`}
        style={{
          width: 48,
          height: 48,
          borderWidth: borda.padrao,
          borderColor: obra.chapter <= 0 ? cor.linha : cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: obra.chapter <= 0 ? cor.disabledBg : cor.surface,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoExtrabold,
            fontSize: 20,
            color: obra.chapter <= 0 ? cor.muted : cor.ink,
          }}
        >
          −
        </Text>
      </Pressable>

      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={{ fontFamily: familias.contador, fontSize: 30, color: cor.ink }}>
          {fmtChap(obra.chapter)}
        </Text>
        <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {obra.lastChapter ? `de ${fmtChap(obra.lastChapter)} ${tipo.unidade}` : tipo.unidade}
        </Text>
      </View>

      <Pressable
        onPress={() => aoMover(1)}
        accessibilityRole="button"
        accessibilityLabel={`Avançar um ${tipo.unidadeLonga.toLowerCase()}`}
        style={{
          minWidth: 72,
          height: 48,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.red,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 16, color: cor.sobreRed }}>
          +1
        </Text>
      </Pressable>
    </View>
  );
}

// ---------- campo vazio apaga o total, e não grava zero ----------
// "0 capítulos no total" é uma obra que não existe. Quem limpa o campo está
// dizendo "não sei o total", que é nulo.
function CapituloFinal({ obra, aoMudar }: { obra: Obra; aoMudar: (n: number | null) => void }) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);
  const [texto, setTexto] = useState(obra.lastChapter === null ? "" : String(obra.lastChapter));

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
      <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
        {tipo.rotuloTotal}
      </Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        onBlur={() => aoMudar(interpretarTotal(texto))}
        keyboardType="numeric"
        placeholder="—"
        placeholderTextColor={cor.muted}
        accessibilityLabel={tipo.rotuloTotal}
        style={{
          minWidth: 72,
          minHeight: 44,
          textAlign: "center",
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
          fontFamily: familias.contador,
          fontSize: 16,
          color: cor.ink,
        }}
      />
    </View>
  );
}

function ChipDeStatus({
  nome,
  ativo,
  aoTocar,
}: {
  nome: NomeDeStatus;
  ativo: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  const corDoStatus = cor[tokensDeStatus[nome].cor];

  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      style={{
        minHeight: 44,
        justifyContent: "center",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pilula,
        paddingHorizontal: espaco.folgado,
        backgroundColor: ativo ? corDoStatus : cor.surface,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 13,
          color: ativo ? cor.sobreStatus : cor.ink,
        }}
      >
        {STATUS[nome].label}
      </Text>
    </Pressable>
  );
}

function Historico({ dias, unidade }: { dias: DiaDeLeitura[]; unidade: string }) {
  const { cor } = useTema();

  if (dias.length === 0) {
    return (
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
        Nenhuma leitura registrada neste aparelho ainda.
      </Text>
    );
  }

  return (
    <View style={{ gap: espaco.apertado }}>
      {dias.map((d) => (
        <View
          key={d.dia}
          style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}
        >
          <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {porExtenso(d.dia)}
          </Text>
          <Text style={{ fontFamily: familias.contador, fontSize: 14, color: cor.ink }}>
            +{fmtChap(d.total)} {unidade}
          </Text>
        </View>
      ))}
    </View>
  );
}
