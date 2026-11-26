import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, raio, tipografia, familias } from "@/design/tokens";
import { fraseDosDados } from "@/nucleo/exportacao";
import { fonteDosDados } from "@/recursos/backup/contexto";
import { entregarArquivo, type Entrega } from "@/recursos/backup/entregar";
import { NadaVeioDoServidor, exportarMeusDados, type Andamento } from "@/recursos/backup/meusDados";
import { registrar } from "@/seguranca/logger";
import { obterFila } from "@/sync/contexto";

// ---------- "Exportar todos os meus dados" (Passo 12h, ADR 0044) ----------
// O botão da web, como componente: mora na tela Dados e backup e no passo
// "Leve uma cópia antes" da exclusão da conta — o mesmo arquivo nos dois
// lugares. Reúne do SERVIDOR (perfil, leituras, mensagens, grupos…), e por
// isso precisa de internet; o que ainda não subiu deste aparelho não está
// lá, e a tela diz isso antes.
type Aviso = { texto: string; erro: boolean };

const FALHA = "Não deu para exportar agora. Nada foi salvo.";

export function ExportarMeusDados({ userId, aoSalvar }: { userId: string; aoSalvar?: () => void }) {
  const { cor } = useTema();
  const [andamento, setAndamento] = useState<Andamento | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [naoSubiram, setNaoSubiram] = useState(0);
  // A trava é uma referência (ADR 0041): dois toques antes de a tela
  // redesenhar não podem reunir tudo duas vezes.
  const emCurso = useRef(false);

  useEffect(() => {
    let viva = true;
    void obterFila()
      .then((fila) => fila.diagnostico(userId))
      .then((q) => {
        if (viva) setNaoSubiram(q.pendentes + q.quarentena);
      })
      .catch((e: unknown) => registrar.aviso("não deu para ler a fila antes de exportar", e));
    return () => {
      viva = false;
    };
  }, [userId]);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  const exportar = async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setAviso(null);
    setAndamento({ feitas: 0, total: 1, o_que: "" });
    try {
      const r = await exportarMeusDados(
        { fonte: fonteDosDados(), userId, entregar: entregarArquivo },
        setAndamento
      );
      setAviso({ texto: fraseDaSaida(r.entrega, r.arquivo), erro: false });
      if (r.entrega === "salvo") aoSalvar?.();
    } catch (e) {
      registrar.aviso("não deu para exportar os dados", e);
      setAviso({ texto: e instanceof NadaVeioDoServidor ? e.message : FALHA, erro: true });
    } finally {
      emCurso.current = false;
      setAndamento(null);
    }
  };

  const ocupado = andamento !== null;

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}>
        Tudo o que o Estanty guarda de você no servidor: perfil, obras e anotações, leituras,
        coleções, amigos, mensagens, grupos, publicações e denúncias. É uma cópia para ler — não
        volta pela importação.
      </Text>
      <Text style={fraco}>
        O arquivo leva as suas mensagens e anotações em texto, e as mensagens que outras pessoas
        mandaram para você. Guarde-o num lugar seu.
      </Text>
      {naoSubiram > 0 ? (
        <Text style={{ ...fraco, color: cor.ink }}>
          {`${naoSubiram} ${naoSubiram === 1 ? "alteração deste aparelho ainda não subiu e não estará" : "alterações deste aparelho ainda não subiram e não estarão"} no arquivo. Para levar a estante como está aqui, use "Exportar a estante".`}
        </Text>
      ) : null}

      <Pressable
        onPress={() => void exportar()}
        disabled={ocupado}
        accessibilityRole="button"
        accessibilityState={{ disabled: ocupado }}
        style={{
          minHeight: 52,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pilula,
          backgroundColor: ocupado ? cor.disabledBg : cor.surface,
        }}
      >
        {ocupado ? (
          <ActivityIndicator color={cor.ink} accessibilityLabel="Reunindo os dados" />
        ) : (
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.ink }}>
            Exportar todos os meus dados
          </Text>
        )}
      </Pressable>

      {andamento ? (
        <Text accessibilityLiveRegion="polite" style={fraco}>
          {andamento.o_que
            ? `Reunindo ${andamento.o_que.replace(/_/g, " ")}… (${andamento.feitas + 1} de ${andamento.total})`
            : andamento.feitas > 0 && andamento.feitas >= andamento.total
              ? "Tudo reunido. Escolha onde salvar o arquivo."
              : "Reunindo…"}
        </Text>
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
    </View>
  );
}

// "Saíram" só com a confirmação do sistema (regra 5).
export function fraseDaSaida(
  entrega: Entrega,
  arquivo: Parameters<typeof fraseDosDados>[0]
): string {
  if (entrega === "cancelado") return "Nada foi salvo: o arquivo não saiu do aparelho.";
  return fraseDosDados(arquivo);
}
