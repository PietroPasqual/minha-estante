import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { entregarArquivo } from "@/recursos/backup/entregar";
import {
  exportarEstante,
  fraseDaExportacao,
  fraseDaFalhaDaExportacao,
} from "@/recursos/backup/exportar";
import { marcarBackup } from "@/recursos/conquistas/contagens";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { registrar } from "@/seguranca/logger";

// ---------- Dados e backup (Passo 12f, ADR 0042) ----------
// O "Exportar estante" da web: um arquivo .json com a estante inteira deste
// aparelho, que a importação da web lê. Sai do aparelho, e não do servidor
// — leva também o que ainda não subiu, e funciona sem internet.
//
// "Exportar todos os meus dados" (perfil, leituras, mensagens…) e importar
// um backup ainda são da web; a tela diz isso.
type Aviso = { texto: string; erro: boolean };

export default function Dados() {
  const { cor } = useTema();
  const userId = useUserId();
  const [total, setTotal] = useState<number | null>(null);
  const [exportando, setExportando] = useState(false);
  // A trava é uma referência, e não o estado (ver ADR 0041): a folha do
  // sistema não pode disparar um segundo arquivo por cima do primeiro.
  const emCurso = useRef(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const contar = useCallback(() => {
    if (!userId) return undefined;
    let viva = true;
    void obterRepositorio()
      .then((repo) => repo.todas(userId))
      .then((obras) => {
        if (viva) setTotal(obras.length);
      })
      .catch((e: unknown) => registrar.aviso("não deu para contar a estante", e));
    return () => {
      viva = false;
    };
  }, [userId]);
  useFocusEffect(contar);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 };

  const exportar = async () => {
    if (!userId || emCurso.current) return;
    emCurso.current = true;
    setExportando(true);
    setAviso(null);
    try {
      const r = await exportarEstante({
        obras: async () => (await obterRepositorio()).todas(userId),
        entregar: entregarArquivo,
        marcarBackup: () => marcarBackup(userId),
      });
      setAviso({ texto: fraseDaExportacao(r), erro: false });
    } catch (e) {
      registrar.aviso("não deu para exportar a estante", e);
      setAviso({ texto: fraseDaFalhaDaExportacao(e), erro: true });
    } finally {
      emCurso.current = false;
      setExportando(false);
    }
  };

  return (
    <Tela titulo="Dados e backup" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Dados e backup" }} />

      <TituloDeSecao>Exportar a estante</TituloDeSecao>
      <Text style={forte}>
        Um arquivo com todas as suas obras — inclusive as arquivadas e as que ainda não subiram —,
        com capítulo, nota, tags, pastas, volumes, releituras, resenhas e anotações. Guarde como
        segurança ou leve para outra conta: a importação da web lê este arquivo.
      </Text>
      {total !== null ? (
        <Text style={fraco}>
          {total === 0
            ? "A estante deste aparelho está vazia."
            : `${total} ${total === 1 ? "obra" : "obras"} neste aparelho.`}
        </Text>
      ) : null}

      <Sombra>
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          <Text style={{ ...forte, fontFamily: familias.corpoBold }}>
            O arquivo leva as suas anotações privadas, em texto.
          </Text>
          <Text style={fraco}>
            Guarde-o num lugar seu. A marca de &quot;mostrar no perfil&quot; não vai junto: quem
            importar o arquivo recebe as anotações fechadas.
          </Text>
        </View>
      </Sombra>

      <Text style={fraco}>
        {Platform.OS === "android"
          ? "Você escolhe a pasta onde o arquivo fica."
          : 'Abre a folha do sistema: escolha "Salvar em Arquivos" ou para onde mandar.'}
      </Text>

      <Pressable
        onPress={() => void exportar()}
        disabled={exportando}
        accessibilityRole="button"
        accessibilityState={{ disabled: exportando }}
        style={{
          minHeight: 52,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pilula,
          backgroundColor: exportando ? cor.disabledBg : cor.surface,
        }}
      >
        {exportando ? (
          <ActivityIndicator color={cor.ink} accessibilityLabel="Exportando" />
        ) : (
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.ink }}>
            Exportar a estante
          </Text>
        )}
      </Pressable>

      {aviso ? (
        <Text
          accessibilityRole={aviso.erro ? "alert" : "text"}
          accessibilityLiveRegion="polite"
          style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
        >
          {aviso.texto}
        </Text>
      ) : null}

      <TituloDeSecao>Ainda pela web</TituloDeSecao>
      <Text style={fraco}>
        Importar um backup e exportar todos os seus dados (perfil, leituras, coleções, amigos,
        mensagens) ainda são feitos pela web.
      </Text>
    </Tela>
  );
}
