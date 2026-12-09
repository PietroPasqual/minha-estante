import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { Confirmacao } from "@/componentes/Confirmacao";
import { Botao, PainelDoCronometro, Preferencia } from "@/componentes/Cronometro";
import { Capa } from "@/componentes/Capa";
import { Cartao } from "@/componentes/Cartao";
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
import { obrasParaFoco } from "@/nucleo/obrasParaFoco";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { Campo } from "@/componentes/Formulario";
import { versaoDaEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { avisoDoAvanco, type Aviso } from "@/recursos/estante/avisoDoAvanco";
import type { Obra } from "@/recursos/estante/repositorio";
import { useSessaoLeitura } from "@/recursos/sessao/useSessaoLeitura";
import { registrar } from "@/seguranca/logger";
import { somaDesde, valorDaChave, type DaChave } from "@/nucleo/daSessao";

// ---------- Ler: a sessão de leitura no nativo ----------
// O que a "janelinha" PiP tentava fazer na web. A regra é a da web, portada
// e conferida contra ela (nucleo/sessaoLeitura.ts); o tempo é derivado de
// instantes gravados no SQLite, e quem avisa o fim com a tela bloqueada é
// uma notificação local agendada (ver recursos/sessao/). ADR 0024.
const ROTULO_DO_ESTADO = {
  lendo: "Lendo",
  pausado: "Sessão pausada",
  intervalo: "Em pausa",
} as const;

export default function Ler() {
  const { cor } = useTema();
  const userId = useUserId();
  const s = useSessaoLeitura(userId);
  const sessao = s.maquina.sessao;
  const [todas, setTodas] = useState<Obra[]>([]);
  const [busca, setBusca] = useState("");
  const [escolhendo, setEscolhendo] = useState(false);
  const [confirmandoEncerrar, setConfirmandoEncerrar] = useState(false);
  // A soma guardada junto com a sessão a que pertence (ver abaixo).
  const [somaDaSessao, setSomaDaSessao] = useState<DaChave<number> | null>(null);
  // O aviso do capítulo é separado do da sessão (`s.aviso`): um fala do
  // cronômetro, o outro do + — fim da obra, total, trava (ADR 0028).
  const [avisoDoCapitulo, setAvisoDoCapitulo] = useState<(Aviso & { obraId: string }) | null>(null);

  const [focada, setFocada] = useState(true);
  const versaoLidaRef = useRef<{ userId: string; versao: number } | null>(null);

  const carregarMesa = useCallback(async () => {
    if (!userId) return;
    versaoLidaRef.current = { userId, versao: versaoDaEstante(userId) };
    const repo = await obterRepositorio();
    setTodas(await repo.listar(userId, { ordem: "recent" }));
  }, [userId]);
  // Lendo primeiro, depois a Fila e o resto; a busca acha qualquer obra.
  const mesa = useMemo(() => obrasParaFoco(todas, busca), [todas, busca]);

  useFocusEffect(
    useCallback(() => {
      setFocada(true);
      if (userId) {
        const v = versaoDaEstante(userId);
        if (versaoLidaRef.current?.userId !== userId || versaoLidaRef.current.versao !== v) {
          void carregarMesa().catch((erro) => registrar.erro("não foi possível ler a mesa", erro));
        }
      }
      return () => setFocada(false);
    }, [carregarMesa, userId])
  );

  // ---------- "nesta sessão" é derivado, e não um contador ----------
  // As leituras que o `+1` grava já têm carimbo. Somar as desta obra desde
  // que a sessão começou é o progresso da sessão — sem um número a mais
  // para guardar, e sem divergir do que a meta da semana conta.
  const obraId = s.obra?.id ?? null;
  const criadaEm = sessao?.criadaEm ?? null;
  const capitulo = s.obra?.chapter ?? null;
  //
  // A soma vale só para a sessão em que foi feita: quando a sessão acaba ou
  // troca, a chave muda e a soma velha deixa de valer sem que o efeito
  // precise zerá-la (zerar no corpo do efeito desenhava a tela duas vezes).
  const chaveDaSessao =
    userId && obraId && criadaEm !== null ? `${userId}:${obraId}:${criadaEm}` : null;
  const nestaSessao = valorDaChave(somaDaSessao, chaveDaSessao, 0);
  useEffect(() => {
    if (!chaveDaSessao || !userId || !obraId || criadaEm === null) return undefined;
    let viva = true;
    void obterRepositorio()
      .then((repo) => repo.leituras.todasDaObra(userId, obraId))
      .then((linhas) => {
        if (viva) setSomaDaSessao({ chave: chaveDaSessao, valor: somaDesde(linhas, criadaEm) });
      })
      .catch((erro: unknown) => registrar.erro("não foi possível somar a sessão", erro));
    return () => {
      viva = false;
    };
  }, [chaveDaSessao, userId, obraId, criadaEm, capitulo]);

  const avancar = async (quanto: number) => {
    if (!userId || !s.obra) return;
    const obra = s.obra;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      const novo = avisoDoAvanco(obra, await repo.avancar(userId, obra.id, quanto));
      setAvisoDoCapitulo(novo ? { ...novo, obraId: obra.id } : null);
      await s.recarregarObra();
    } catch (erro) {
      registrar.erro("não foi possível registrar o progresso", erro);
      setAvisoDoCapitulo({
        texto: "Não foi possível registrar o progresso. Tente de novo.",
        obraId: obra.id,
      });
    }
  };

  const desfazer = async () => {
    if (!userId || !avisoDoCapitulo?.volta) return;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      await repo.desfazer(userId, avisoDoCapitulo.obraId, avisoDoCapitulo.volta);
      setAvisoDoCapitulo(null);
      await s.recarregarObra();
    } catch (erro) {
      registrar.erro("não foi possível desfazer", erro);
      setAvisoDoCapitulo({
        ...avisoDoCapitulo,
        texto: "Não foi possível desfazer. Tente de novo.",
      });
    }
  };

  const escolher = (obra: Obra) => {
    setEscolhendo(false);
    void s.despachar(
      sessao ? { tipo: "definirObraDaSessao", obra } : { tipo: "iniciarSessaoLeitura", obra }
    );
  };

  // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
  const unidadeDaSessao = s.obra ? tipoDe(s.obra).unidade : "cap.";
  // "cap.", "ep." e "pág." já fecham a frase; só "min" pede o ponto.
  const fimDaFrase = unidadeDaSessao.endsWith(".") ? "" : ".";
  const encerrar = () => setConfirmandoEncerrar(true);
  const encerrarDeVez = () => {
    setConfirmandoEncerrar(false);
    void s.despachar({ tipo: "encerrarSessaoLeitura" });
  };

  const iniciar =
    (tipo: "iniciarLimiteLeitura" | "iniciarCronometroPausa") => async (minutos: number | string) =>
      (await s.despachar({ tipo, minutos }))?.retorno === true;

  return (
    <Tela titulo="Ler" naAba ativa={focada}>
      {s.aviso ? (
        <Pressable
          onPress={s.limparAviso}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          accessibilityHint="Toque para dispensar"
          style={{
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderLeftWidth: 8,
            borderLeftColor: cor.green,
            backgroundColor: cor.surface,
            padding: espaco.padrao,
            borderRadius: raio.pequeno,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, color: cor.ink }}>{s.aviso}</Text>
        </Pressable>
      ) : null}
      {avisoDoCapitulo ? (
        <AvisoComDesfazer
          texto={avisoDoCapitulo.texto}
          aoDesfazer={avisoDoCapitulo.volta ? () => void desfazer() : undefined}
          aoFechar={() => setAvisoDoCapitulo(null)}
        />
      ) : null}

      {sessao && s.maquina.antiga ? (
        <Cartao>
          <View style={cartao(cor)}>
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}>
              Há uma sessão de mais de 24 horas.
            </Text>
            <Text style={{ fontFamily: familias.corpo, color: cor.ink }}>
              Quer retomar de onde parou, ou começar do zero?
            </Text>
            <View style={{ flexDirection: "row", gap: espaco.apertado, flexWrap: "wrap" }}>
              <Botao
                rotulo="Retomar"
                principal
                aoTocar={() => void s.despachar({ tipo: "aceitarSessaoAntiga" })}
              />
              <Botao
                rotulo="Descartar"
                perigo
                aoTocar={() => void s.despachar({ tipo: "encerrarSessaoLeitura" })}
              />
            </View>
          </View>
        </Cartao>
      ) : null}

      {!sessao ? (
        <>
          <Cartao discreto>
            <View style={cartao(cor)}>
              <Text
                style={{ fontFamily: familias.corpo, fontSize: 16, lineHeight: 24, color: cor.ink }}
              >
                {mesa.length || busca.trim()
                  ? "Comece o cronômetro agora ou toque numa obra abaixo."
                  : "Comece o cronômetro agora."}
              </Text>
              <Botao
                rotulo="Começar a ler"
                principal
                aoTocar={() => void s.despachar({ tipo: "abrirFoco" })}
              />
            </View>
          </Cartao>
          <ListaDaMesa obras={mesa} busca={busca} aoBuscar={setBusca} aoEscolher={escolher} />
        </>
      ) : !s.maquina.antiga ? (
        <>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: familias.corpoBold,
              fontSize: tipografia.meta.tamanho,
              color: cor.ink,
            }}
          >
            {ROTULO_DO_ESTADO[sessao.estado]}
          </Text>

          <Cartao>
            <View style={cartao(cor)}>
              {s.obra ? (
                <>
                  <Text
                    numberOfLines={2}
                    style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.ink }}
                  >
                    {s.obra.name}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
                    <Botao
                      rotulo="−1"
                      dica={`Volta 1 ${tipoDe(s.obra).unidade}`}
                      aoTocar={() => void avancar(-1)}
                    />
                    <Text
                      accessibilityLabel={`${tipoDe(s.obra).unidade} ${fmtChap(s.obra.chapter)}`}
                      style={{
                        fontFamily: familias.marca,
                        fontSize: 26,
                        lineHeight: 32,
                        color: cor.ink,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: familias.corpoBold,
                          fontSize: tipografia.meta.tamanho,
                          color: cor.muted,
                        }}
                      >
                        {`${tipoDe(s.obra).unidade} `}
                      </Text>
                      {fmtChap(s.obra.chapter)}
                    </Text>
                    <Botao
                      rotulo="+1"
                      principal
                      dica={`Avança 1 ${tipoDe(s.obra).unidade}`}
                      aoTocar={() => void avancar(1)}
                    />
                  </View>
                  <Text style={{ fontFamily: familias.corpo, color: cor.muted }}>
                    {nestaSessao > 0
                      ? `Nesta sessão: +${fmtChap(nestaSessao)} ${tipoDe(s.obra).unidade}`
                      : "Nada registrado nesta sessão ainda."}
                  </Text>
                </>
              ) : sessao.obraId && s.obra === null ? (
                <Text style={{ fontFamily: familias.corpo, color: cor.ink }}>
                  A obra desta sessão saiu da estante. Escolha outra ou siga só com o cronômetro.
                </Text>
              ) : (
                <Text style={{ fontFamily: familias.corpo, color: cor.ink }}>
                  Sessão só com o cronômetro.
                </Text>
              )}
              <Botao
                rotulo={s.obra ? "Trocar a obra" : "Escolher a obra"}
                aoTocar={() => setEscolhendo((v) => !v)}
              />
            </View>
          </Cartao>

          {escolhendo ? (
            <ListaDaMesa obras={mesa} busca={busca} aoBuscar={setBusca} aoEscolher={escolher} />
          ) : null}

          <PainelDoCronometro
            titulo="Tempo de leitura"
            tipo="leitura"
            timer={sessao.limiteLeitura}
            agora={s.agora}
            iniciar={iniciar("iniciarLimiteLeitura")}
            pausar={() => void s.despachar({ tipo: "pausarLimiteLeitura" })}
            retomar={() => void s.despachar({ tipo: "retomarLimiteLeitura" })}
            acrescentar={() => void s.despachar({ tipo: "acrescentarLimiteLeitura", minutos: 5 })}
            cancelar={() => void s.despachar({ tipo: "cancelarLimiteLeitura" })}
          />
          <PainelDoCronometro
            titulo="Pausa"
            tipo="pausa"
            timer={sessao.cronometroPausa}
            agora={s.agora}
            iniciar={iniciar("iniciarCronometroPausa")}
            pausar={() => void s.despachar({ tipo: "pausarCronometroPausa" })}
            retomar={() => void s.despachar({ tipo: "retomarCronometroPausa" })}
            acrescentar={() => void s.despachar({ tipo: "acrescentarCronometroPausa", minutos: 5 })}
            cancelar={() => void s.despachar({ tipo: "cancelarCronometroPausa" })}
          />

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            {sessao.estado === "intervalo" ? (
              <Botao
                rotulo="Voltar para a leitura"
                principal
                aoTocar={() => void s.despachar({ tipo: "voltarParaLeitura" })}
              />
            ) : (
              <Botao
                rotulo={sessao.estado === "lendo" ? "Pausar a sessão" : "Retomar a sessão"}
                aoTocar={() => void s.despachar({ tipo: "alternarPausaSessao" })}
              />
            )}
            <Botao rotulo="Encerrar" perigo aoTocar={encerrar} />
          </View>

          {s.permissao === false ? (
            <Text style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.ink }}>
              As notificações estão desligadas para o Estanty: o fim do cronômetro só aparece com o
              app aberto. Dá para ligar nos ajustes do aparelho.
            </Text>
          ) : null}
        </>
      ) : null}

      <TituloDeSecao>Ao terminar</TituloDeSecao>
      <View style={{ gap: espaco.respiro }}>
        <Preferencia
          rotulo="Tocar som"
          valor={s.preferencias.som}
          aoMudar={(v) => void s.mudarPreferencia("som", v)}
        />
        <Preferencia
          rotulo="Vibrar"
          valor={s.preferencias.vibrar}
          aoMudar={(v) => void s.mudarPreferencia("vibrar", v)}
        />
        <Preferencia
          rotulo="Manter a tela acesa enquanto lê"
          valor={s.preferencias.telaAcesa}
          aoMudar={(v) => void s.mudarPreferencia("telaAcesa", v)}
        />
      </View>

      <Confirmacao
        visivel={confirmandoEncerrar}
        titulo="Encerrar a sessão?"
        texto={
          nestaSessao > 0
            ? `Nesta sessão: +${fmtChap(nestaSessao)} ${unidadeDaSessao}${fimDaFrase} O progresso já está salvo.`
            : "O cronômetro para e a sessão sai do aparelho."
        }
        rotuloDaSaida="Continuar lendo"
        rotuloDaAcao="Encerrar"
        aoConfirmar={encerrarDeVez}
        aoCancelar={() => setConfirmandoEncerrar(false)}
      />
    </Tela>
  );
}

function ListaDaMesa({
  obras,
  busca,
  aoBuscar,
  aoEscolher,
}: {
  obras: Obra[];
  busca: string;
  aoBuscar: (b: string) => void;
  aoEscolher: (o: Obra) => void;
}) {
  const { cor } = useTema();
  const router = useRouter();
  // Sem obra nenhuma E sem busca: a estante está vazia (ou só tem finalizadas).
  if (!obras.length && !busca.trim()) {
    return (
      <View style={{ gap: espaco.padrao }}>
        <Text style={{ fontFamily: familias.corpo, color: cor.muted }}>
          Nenhuma obra para ler agora.
        </Text>
        <Botao rotulo="Adicionar obra" aoTocar={() => router.push("/obra/nova")} />
      </View>
    );
  }
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Em cima da mesa</TituloDeSecao>
      <Campo
        rotulo="Buscar obra"
        value={busca}
        onChangeText={aoBuscar}
        placeholder="Nome, #tag ou pasta"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      {!obras.length ? (
        <Text style={{ fontFamily: familias.corpo, color: cor.muted }}>
          Nenhuma obra com esse nome.
        </Text>
      ) : null}
      {obras.map((obra) => {
        const unidade = tipoDe(obra).unidade;
        const parte = obra.lastChapter
          ? Math.max(0, Math.min(1, obra.chapter / obra.lastChapter))
          : null;
        return (
          <Pressable
            key={obra.id}
            onPress={() => aoEscolher(obra)}
            accessibilityRole="button"
            accessibilityLabel={`Ler ${obra.name}, ${unidade} ${fmtChap(obra.chapter)}`}
            style={({ pressed }) => ({
              minHeight: 48,
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.pequeno,
              backgroundColor: pressed ? cor.surface2 : cor.surface,
              padding: espaco.apertado,
              flexDirection: "row",
              alignItems: "center",
              gap: espaco.padrao,
            })}
          >
            <Capa url={obra.coverUrl} nome={obra.name} largura={44} altura={64} />
            <View style={{ flex: 1, gap: espaco.respiro }}>
              <Text
                numberOfLines={2}
                style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
              >
                {obra.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontFamily: familias.corpo, fontSize: 13, color: cor.muted }}
              >
                {`${tokensDeStatus[obra.status].rotulo} · ${unidade} ${fmtChap(obra.chapter)}${
                  obra.lastChapter ? ` de ${fmtChap(obra.lastChapter)}` : ""
                }`}
              </Text>
              {parte !== null ? (
                <View
                  testID={`progresso-da-mesa-${obra.id}`}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    marginTop: espaco.respiro,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: cor.surface2,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: `${Math.round(parte * 100)}%`,
                      height: "100%",
                      backgroundColor: parte >= 1 ? cor.green : cor.red,
                    }}
                  />
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// O miolo dos cartões. A borda e o fundo são da `Cartao` em volta: repetir
// os dois aqui desenhava uma moldura dupla (primeiro APK, Passo 16b).
const cartao = (_cor: { ink: string; surface: string }) => ({
  padding: espaco.padrao,
  gap: espaco.padrao,
});
