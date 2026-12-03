import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from "react-native";

import { ExportarMeusDados } from "@/componentes/ExportarMeusDados";
import { Cartao } from "@/componentes/Cartao";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useSessao } from "@/dados/useSessao";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  PASSOS,
  confirmacaoConfere,
  mensagemDoQueFaltou,
  proximoPasso,
  type Passo,
} from "@/nucleo/auth/exclusao";
import {
  clienteDeAuth,
  clienteDeExclusao,
  faxinaDaConta,
  faxinaDeSaida,
} from "@/recursos/auth/contexto";
import { apagarConta, limparAConta, reautenticar, sair } from "@/recursos/auth/servico";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { registrar } from "@/seguranca/logger";

const SUPORTE = "https://estanty.com.br/suporte.html";

const DESDE_SEMPRE = "1970-01-01T00:00:00.000Z";

type Contagem = { rotulo: string; n: number };

export default function ApagarConta() {
  const { cor } = useTema();
  const router = useRouter();
  const { userId, email } = useSessao();

  const [passo, setPasso] = useState<Passo>("relatorio");
  const [contagens, setContagens] = useState<Contagem[] | null>(null);
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendencia, setPendencia] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // A trava é uma referência (ADR 0041 e 0050): dois toques antes de a
  // tela redesenhar não podem mandar dois pedidos de exclusão.
  const emCurso = useRef(false);
  const [copiada, setCopiada] = useState(false);

  // ---------- o relatório conta o que ESTE aparelho sabe ----------
  // A web conta a partir da mesma consulta que a exportação faz, e assim o
  // relatório não promete apagar uma coisa e a exportação levar outra. Aqui
  // não há exportação, então a contagem é a local — e a tela diz isso, em vez
  // de apresentar um número parcial como se fosse o total.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      void (async () => {
        try {
          const repo = await obterRepositorio();
          // `todas`, e não `listar`: a conta apaga as arquivadas também, e o
          // relatório tem de contá-las.
          const obras = await repo.todas(userId);
          const leituras = await repo.leituras.desde(userId, DESDE_SEMPRE);
          setContagens(
            [
              { rotulo: obras.length === 1 ? "obra" : "obras", n: obras.length },
              {
                rotulo: leituras.length === 1 ? "leitura registrada" : "leituras registradas",
                n: leituras.length,
              },
            ].filter((l) => l.n > 0)
          );
        } catch (e) {
          registrar.aviso("não deu para contar a estante local", e);
          setContagens([]);
        }
      })();
    }, [userId])
  );

  const avancar = () => {
    void Haptics.selectionAsync();
    setErro(null);
    const seguinte = proximoPasso(passo);
    if (seguinte) setPasso(seguinte);
  };

  const conferirSenha = async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const { erro: falha } = await reautenticar(clienteDeAuth(), email ?? "", senha);
      if (falha) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setErro(falha);
        return;
      }
      setSenha("");
      setPasso("confirmar");
    } finally {
      emCurso.current = false;
      setOcupado(false);
    }
  };

  const executar = async () => {
    if (emCurso.current) return;
    if (!confirmacaoConfere(confirmacao, email)) {
      setErro("O endereço digitado não é o desta conta.");
      return;
    }
    emCurso.current = true;
    setOcupado(true);
    setErro(null);
    setPasso("apagando");

    try {
      const r = await apagarConta(clienteDeExclusao());

      if (r.estado === "nao-publicada") {
        setPasso("confirmar");
        setErro(
          "A exclusão de conta ainda não foi publicada neste projeto. Nada foi apagado — escreva para o suporte."
        );
        return;
      }
      if (r.estado === "erro") {
        setPasso("confirmar");
        setErro(r.mensagem);
        return;
      }
      // ---------- dizer que apagou quando sobrou coisa é a mentira mais cara ----------
      // A função devolve 200 mesmo com pendência. A tela lê o que faltou e
      // decide o que dizer — inclusive se manda tentar de novo.
      if (r.estado === "faltou") {
        setPasso("confirmar");
        setPendencia(mensagemDoQueFaltou(r.faltou));
        return;
      }

      // Apagou. Aqui a faxina é MAIOR que a de sair: a estante local, a
      // história e a fila desta conta também vão embora. Ao sair elas ficam
      // porque a conta volta; ao apagar, a conta não existe mais, a fila dela
      // nunca vai subir, e guardar dados de uma conta que a pessoa pediu para
      // apagar é o que esta tela existe para evitar.
      if (userId) await limparAConta(faxinaDaConta(), userId);
      // E a sessão sai do mesmo jeito que num logout: ela não vale mais
      // nada, e deixá-la faria a próxima abertura tentar usar um usuário que
      // não existe.
      await sair(clienteDeAuth(), faxinaDeSaida());
      router.replace("/entrar");
    } catch (e) {
      registrar.erro("a exclusão falhou de um jeito não previsto", e);
      setPasso("confirmar");
      setErro("Não foi possível continuar. Nada foi apagado.");
    } finally {
      emCurso.current = false;
      setOcupado(false);
    }
  };

  return (
    <Tela titulo="Apagar conta" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
        Passo {PASSOS.indexOf(passo) + 1} de {PASSOS.length - 1}
      </Text>

      {pendencia ? (
        <View
          style={{
            borderWidth: borda.enfase,
            borderColor: cor.red,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface,
            padding: espaco.padrao,
            gap: espaco.apertado,
          }}
        >
          <Text
            accessibilityRole="alert"
            style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 23 }}
          >
            {pendencia}
          </Text>
          <Botao texto="Escrever para o suporte" aoTocar={() => void Linking.openURL(SUPORTE)} />
        </View>
      ) : null}

      {passo === "relatorio" ? (
        <>
          <TituloDeSecao>O que vai embora</TituloDeSecao>
          <Cartao>
            <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
              {contagens === null ? (
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                  Contando…
                </Text>
              ) : contagens.length === 0 ? (
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                  Este aparelho não tem nada guardado desta conta.
                </Text>
              ) : (
                contagens.map((l) => (
                  <View key={l.rotulo} style={{ flexDirection: "row", gap: espaco.apertado }}>
                    <Text style={{ fontFamily: familias.contador, fontSize: 15, color: cor.ink }}>
                      {l.n}
                    </Text>
                    <Text style={{ fontSize: 15, color: cor.ink }}>{l.rotulo}</Text>
                  </View>
                ))
              )}
            </View>
          </Cartao>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
            Esta contagem é do que está neste aparelho. No servidor também estão o seu perfil, as
            amizades, as mensagens, as publicações e os comentários — tudo isso vai embora junto, e
            não volta.
          </Text>
          <Botao texto="Continuar" aoTocar={avancar} />
        </>
      ) : null}

      {passo === "backup" ? (
        <>
          <TituloDeSecao>Leve uma cópia antes</TituloDeSecao>
          <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}>
            Depois de apagar não há como recuperar nada — nem por suporte.
          </Text>
          {/* O mesmo arquivo da tela Dados e backup (Passo 12h, ADR 0044). */}
          {userId ? <ExportarMeusDados userId={userId} aoSalvar={() => setCopiada(true)} /> : null}
          {copiada ? (
            <Botao texto="Continuar" aoTocar={avancar} />
          ) : (
            <Botao texto="Já tenho a cópia, continuar" aoTocar={avancar} discreto />
          )}
        </>
      ) : null}

      {passo === "senha" ? (
        <>
          <TituloDeSecao>Confirme que é você</TituloDeSecao>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
            Um aparelho destravado na mão de outra pessoa tem a sessão viva. A senha é o que separa
            você de quem pegou o celular.
          </Text>
          <TextInput
            value={senha}
            onChangeText={setSenha}
            placeholder="Sua senha"
            placeholderTextColor={cor.muted}
            accessibilityLabel="Sua senha"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            style={campo(cor)}
          />
          <Botao
            texto={ocupado ? "Conferindo…" : "Conferir"}
            aoTocar={() => void conferirSenha()}
            ocupado={ocupado}
          />
        </>
      ) : null}

      {passo === "confirmar" || passo === "apagando" ? (
        <>
          <TituloDeSecao>Escreva o seu e-mail</TituloDeSecao>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
            Digite {email ?? "o e-mail da conta"} para confirmar. Isto não tem volta.
          </Text>
          <TextInput
            value={confirmacao}
            onChangeText={setConfirmacao}
            placeholder={email ?? ""}
            placeholderTextColor={cor.muted}
            accessibilityLabel="Digite o e-mail da conta para confirmar"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={passo === "confirmar"}
            style={campo(cor)}
          />
          <Pressable
            onPress={() => void executar()}
            disabled={ocupado || !confirmacaoConfere(confirmacao, email)}
            accessibilityRole="button"
            accessibilityLabel="Apagar a minha conta"
            accessibilityState={{
              disabled: ocupado || !confirmacaoConfere(confirmacao, email),
              busy: passo === "apagando",
            }}
            style={{
              minHeight: 52,
              justifyContent: "center",
              alignItems: "center",
              borderWidth: borda.padrao,
              borderColor: cor.linha,
              borderRadius: raio.pequeno,
              backgroundColor:
                confirmacaoConfere(confirmacao, email) && !ocupado ? cor.red : cor.disabledBg,
            }}
          >
            {passo === "apagando" ? (
              <ActivityIndicator color={cor.ink} />
            ) : (
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: 15,
                  color: confirmacaoConfere(confirmacao, email) ? cor.sobreRed : cor.muted,
                }}
              >
                Apagar a minha conta
              </Text>
            )}
          </Pressable>
        </>
      ) : null}

      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{
            fontFamily: familias.corpoSemibold,
            fontSize: tipografia.meta.tamanho,
            color: cor.red,
            lineHeight: 19,
          }}
        >
          {erro}
        </Text>
      ) : null}

      {passo === "apagando" ? null : (
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
            Cancelar
          </Text>
        </Pressable>
      )}
    </Tela>
  );
}

const campo = (cor: { ink: string; surface: string; contorno: string }) => ({
  minHeight: 48,
  borderWidth: borda.padrao,
  borderColor: cor.contorno,
  borderRadius: raio.medio,
  backgroundColor: cor.surface,
  paddingHorizontal: espaco.padrao,
  fontFamily: familias.corpo,
  fontSize: tipografia.corpo.tamanho,
  color: cor.ink,
});

function Botao({
  texto,
  aoTocar,
  discreto,
  ocupado,
}: {
  texto: string;
  aoTocar: () => void;
  discreto?: boolean;
  ocupado?: boolean;
}) {
  const { cor } = useTema();

  return (
    <Pressable
      onPress={aoTocar}
      disabled={ocupado}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(ocupado) }}
      style={{
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: borda.padrao,
        borderColor: discreto ? cor.linha : cor.red,
        borderRadius: raio.medio,
        backgroundColor: discreto ? cor.surface : cor.red,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 14,
          color: discreto ? cor.ink : cor.sobreRed,
        }}
      >
        {texto}
      </Text>
    </Pressable>
  );
}
