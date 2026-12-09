import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Share, Text, View } from "react-native";

import { ExportarMeusDados } from "@/componentes/ExportarMeusDados";
import { Cartao } from "@/componentes/Cartao";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  previaDoBackup,
  relatorio,
  resumo,
  type ObraQueNaoEntra,
  type PreviaDoBackup,
} from "@/nucleo/backup";
import { entregarArquivo } from "@/recursos/backup/entregar";
import {
  exportarEstante,
  fraseDaExportacao,
  fraseDaFalhaDaExportacao,
} from "@/recursos/backup/exportar";
import {
  ProblemaNoBackup,
  escolherBackup,
  juntarPorLinha,
  restaurar,
  type FimDaImportacao,
} from "@/recursos/backup/importar";
import { marcarBackup } from "@/recursos/conquistas/contagens";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { jaDesceu } from "@/recursos/estante/descer";
import { registrar } from "@/seguranca/logger";
import { useSincronizacao } from "@/sync/useSincronizacao";

// ---------- Dados e backup (Passo 12f, ADR 0042) ----------
// O "Exportar estante" da web: um arquivo .json com a estante inteira deste
// aparelho, que a importação da web lê. Sai do aparelho, e não do servidor
// — leva também o que ainda não subiu, e funciona sem internet.
//
// Desde o 12g (ADR 0043), também IMPORTA um backup, com prévia; e desde o
// 12h (ADR 0044), exporta TODOS os dados da conta — o arquivo de leitura da
// web, com perfil, leituras, mensagens e o resto.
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

      <Cartao discreto>
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          <Text style={{ ...forte, fontFamily: familias.corpoBold }}>
            O arquivo leva as suas anotações privadas, em texto.
          </Text>
          <Text style={fraco}>
            Guarde-o num lugar seu. A marca de &quot;mostrar no perfil&quot; não vai junto: quem
            importar o arquivo recebe as anotações fechadas.
          </Text>
        </View>
      </Cartao>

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
          borderRadius: raio.medio,
          backgroundColor: exportando ? cor.disabledBg : cor.surface,
        }}
      >
        {exportando ? (
          <ActivityIndicator color={cor.ink} accessibilityLabel="Exportando" />
        ) : (
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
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

      {userId ? <ImportarBackup userId={userId} aoTerminar={contar} /> : null}

      {userId ? (
        <>
          <TituloDeSecao>Exportar todos os seus dados</TituloDeSecao>
          <ExportarMeusDados userId={userId} />
        </>
      ) : null}
    </Tela>
  );
}

// ---------- importar um backup (Passo 12g, ADR 0043) ----------
// Escolher o arquivo → a PRÉVIA (o que entra, o que já estava aqui, o que
// não entra e por quê) → importar, com o andamento → o que aconteceu. Nada
// é gravado antes de a pessoa ver a prévia e mandar.
//
// Como na importação do AniList (ADR 0035), a prévia só vale contra a
// estante que JÁ desceu: antes da primeira descida, o que a pessoa tem no
// servidor ainda não está no aparelho, e tudo pareceria novo — e entraria
// repetido.
const MOSTRAR = 20;

function ImportarBackup({ userId, aoTerminar }: { userId: string; aoTerminar: () => void }) {
  const { cor } = useTema();
  const { disparar } = useSincronizacao();
  const [fase, setFase] = useState<"inicio" | "previa" | "importando" | "fim">("inicio");
  const [previa, setPrevia] = useState<PreviaDoBackup | null>(null);
  const [andamento, setAndamento] = useState({ feitas: 0, total: 0 });
  const [fim, setFim] = useState<FimDaImportacao | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [lendo, setLendo] = useState(false);
  const emCurso = useRef(false);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 };

  const escolher = async () => {
    if (emCurso.current) return;
    setAviso(null);
    if (!jaDesceu(userId)) {
      disparar("manual");
      setAviso({
        texto:
          "Sua estante ainda está chegando do servidor. Espere um instante e tente de novo — sem isso, o que você já tem apareceria como novo.",
        erro: true,
      });
      return;
    }
    emCurso.current = true;
    setLendo(true);
    try {
      const lido = await escolherBackup();
      if (lido === "cancelado") {
        setAviso({ texto: "Nada foi importado.", erro: false });
        return;
      }
      const obras = await (await obterRepositorio()).todas(userId);
      setPrevia(previaDoBackup(lido.dados, obras));
      setFase("previa");
    } catch (e) {
      if (e instanceof ProblemaNoBackup) {
        setAviso({ texto: `${e.message} Nada foi importado.`, erro: true });
      } else {
        registrar.aviso("não deu para ler o backup", e);
        setAviso({ texto: "Não deu para abrir o arquivo. Nada foi importado.", erro: true });
      }
    } finally {
      emCurso.current = false;
      setLendo(false);
    }
  };

  const importar = async () => {
    if (!previa || emCurso.current) return;
    emCurso.current = true;
    setFase("importando");
    setAndamento({ feitas: 0, total: previa.prontas.length });
    try {
      const repo = await obterRepositorio();
      const r = await restaurar(
        (obras, aoAndar) => repo.importar(userId, obras, aoAndar),
        previa,
        (feitas, total) => setAndamento({ feitas, total })
      );
      setFim(r);
      setFase("fim");
      // O que entrou sobe agora, se houver rede.
      disparar("manual");
      aoTerminar();
    } catch (e) {
      registrar.aviso("não deu para importar o backup", e);
      setAviso({ texto: "Não deu para importar agora. Nada foi importado.", erro: true });
      setFase("inicio");
    } finally {
      emCurso.current = false;
    }
  };

  const recomecar = () => {
    setPrevia(null);
    setFim(null);
    setAviso(null);
    setFase("inicio");
  };

  const naoEntram = previa ? juntarPorLinha(previa.invalidas, previa.recusadas) : [];

  return (
    <>
      <TituloDeSecao>Importar um backup</TituloDeSecao>
      {fase === "inicio" ? (
        <>
          <Text style={forte}>
            Escolha um arquivo de backup do Estanty — deste app ou da web. Antes de gravar, você vê
            o que vai entrar. O que você já tem (pelo nome) não entra de novo.
          </Text>
          <BotaoDeBackup
            rotulo="Escolher o arquivo"
            ocupado={lendo}
            rotuloOcupado="Lendo o arquivo"
            aoTocar={() => void escolher()}
          />
        </>
      ) : null}

      {fase === "previa" && previa ? (
        <Cartao discreto>
          <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
            <Text style={{ ...forte, fontFamily: familias.corpoBold }}>
              {previa.prontas.length === 0
                ? "Nada novo para importar."
                : `${previa.prontas.length} ${previa.prontas.length === 1 ? "obra vai entrar" : "obras vão entrar"}.`}
            </Text>
            {previa.duplicadas ? (
              <Text style={fraco}>
                {`${previa.duplicadas} já ${previa.duplicadas === 1 ? "estava" : "estavam"} aqui (mesmo nome) e não ${previa.duplicadas === 1 ? "entra" : "entram"} de novo.`}
              </Text>
            ) : null}
            {naoEntram.length ? (
              <>
                <Text style={{ ...fraco, color: cor.ink }}>
                  {`${naoEntram.length} não ${naoEntram.length === 1 ? "vai" : "vão"} entrar:`}
                </Text>
                <OQueNaoEntra itens={naoEntram} />
              </>
            ) : null}
            {previa.prontas.length ? (
              <Text style={fraco}>As anotações entram privadas, como na web.</Text>
            ) : null}
            {previa.prontas.length ? (
              <BotaoDeBackup
                rotulo={`Importar ${previa.prontas.length} ${previa.prontas.length === 1 ? "obra" : "obras"}`}
                ocupado={false}
                rotuloOcupado=""
                aoTocar={() => void importar()}
              />
            ) : null}
            <Pressable
              onPress={recomecar}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}
            >
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
                {previa.prontas.length ? "Cancelar" : "Fechar"}
              </Text>
            </Pressable>
          </View>
        </Cartao>
      ) : null}

      {fase === "importando" ? (
        <View style={{ gap: espaco.apertado }}>
          <ActivityIndicator color={cor.ink} accessibilityLabel="Importando" />
          <Text accessibilityLiveRegion="polite" style={fraco}>
            {`Importando ${andamento.feitas} de ${andamento.total}…`}
          </Text>
        </View>
      ) : null}

      {fase === "fim" && fim ? (
        <View style={{ gap: espaco.apertado }}>
          <Text
            accessibilityLiveRegion="polite"
            style={{ ...forte, fontFamily: familias.corpoBold }}
          >
            {resumo({
              criadas: fim.criadas,
              duplicadas: fim.duplicadas,
              invalidas: fim.doArquivo.length,
              falhas: fim.falhas.length,
            })}
          </Text>
          {fim.criadas ? (
            <Text style={fraco}>
              {fim.criadas === 1
                ? "Ela já está na estante deste aparelho e sobe quando houver internet."
                : "Elas já estão na estante deste aparelho e sobem quando houver internet."}
            </Text>
          ) : null}
          {fim.falhas.length ? (
            <Text accessibilityRole="alert" style={{ ...fraco, color: cor.red }}>
              {`${fim.falhas.length} não ${fim.falhas.length === 1 ? "foi gravada" : "foram gravadas"} neste aparelho. Importe o mesmo arquivo de novo: o que já entrou não entra repetido.`}
            </Text>
          ) : null}
          {fim.doArquivo.length ? <OQueNaoEntra itens={fim.doArquivo} /> : null}
          <Pressable
            onPress={recomecar}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              Escolher outro arquivo
            </Text>
          </Pressable>
        </View>
      ) : null}

      {aviso ? (
        <Text
          accessibilityRole={aviso.erro ? "alert" : "text"}
          accessibilityLiveRegion="polite"
          style={{ ...fraco, color: aviso.erro ? cor.red : cor.ink }}
        >
          {aviso.texto}
        </Text>
      ) : null}
    </>
  );
}

// A lista do que não entra, com o motivo de cada uma. Na tela, as
// primeiras; o RELATÓRIO da web (`relatorio`, por vetor), com todas, vai
// pela folha do sistema — é o "Baixar relatório" de lá. Só leva nome,
// linha e motivo: nada de anotação.
function OQueNaoEntra({ itens }: { itens: readonly ObraQueNaoEntra[] }) {
  const { cor } = useTema();
  const [falhou, setFalhou] = useState(false);
  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  const compartilhar = () => {
    setFalhou(false);
    Share.share({ message: relatorio({ invalidas: itens }, new Date()) }).catch((e: unknown) => {
      registrar.aviso("não deu para compartilhar o relatório", e);
      setFalhou(true);
    });
  };

  return (
    <View style={{ gap: 4 }}>
      {itens.slice(0, MOSTRAR).map((i) => (
        <Text key={i.linha} style={fraco}>
          {`linha ${i.linha}: ${i.nome} — ${i.motivo}`}
        </Text>
      ))}
      {itens.length > MOSTRAR ? (
        <Text style={fraco}>{`e mais ${itens.length - MOSTRAR}.`}</Text>
      ) : null}
      <Pressable
        onPress={compartilhar}
        accessibilityRole="button"
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
          Compartilhar o relatório
        </Text>
      </Pressable>
      {falhou ? (
        <Text accessibilityRole="alert" style={{ ...fraco, color: cor.red }}>
          Não deu para abrir a folha de compartilhar.
        </Text>
      ) : null}
    </View>
  );
}

function BotaoDeBackup({
  rotulo,
  ocupado,
  rotuloOcupado,
  aoTocar,
}: {
  rotulo: string;
  ocupado: boolean;
  rotuloOcupado: string;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={ocupado}
      accessibilityRole="button"
      accessibilityState={{ disabled: ocupado }}
      style={{
        minHeight: 52,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: ocupado ? cor.disabledBg : cor.surface,
      }}
    >
      {ocupado ? (
        <ActivityIndicator color={cor.ink} accessibilityLabel={rotuloOcupado} />
      ) : (
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
          {rotulo}
        </Text>
      )}
    </Pressable>
  );
}
