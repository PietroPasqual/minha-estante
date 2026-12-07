import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Marca } from "@/componentes/Marca";
import { Cartao } from "@/componentes/Cartao";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { DICA_SENHA } from "@/nucleo/auth/senha";
import { urlDe } from "@/nucleo/sobre";
import { clienteDeAuth, nickLivre } from "@/recursos/auth/contexto";
import { cadastrar, entrar, recuperarSenha } from "@/recursos/auth/servico";
import { limparNick } from "@/recursos/perfil/conta";
import { registrar } from "@/seguranca/logger";

type Modo = "entrar" | "cadastro" | "recuperar";

const TITULO: Record<Modo, string> = {
  entrar: "Entrar",
  cadastro: "Criar conta",
  recuperar: "Recuperar senha",
};

const BOTAO: Record<Modo, string> = {
  entrar: "Entrar",
  cadastro: "Criar conta",
  recuperar: "Enviar link",
};

export default function Entrar() {
  const { cor } = useTema();
  const inserções = useSafeAreaInsets();

  const [modo, setModo] = useState<Modo>("entrar");
  const [nome, setNome] = useState("");
  const [nick, setNick] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // A trava é uma referência (ADR 0041 e 0050): o `ocupado` do toque é o
  // da última renderização, e dois toques antes de a tela redesenhar —
  // num Android fraco, centenas de milissegundos — mandavam dois pedidos.
  const emCurso = useRef(false);

  const trocarModo = (novo: Modo) => {
    void Haptics.selectionAsync();
    setModo(novo);
    setErro(null);
    setAviso(null);
  };

  const enviar = async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setOcupado(true);
    setErro(null);
    setAviso(null);
    try {
      const cliente = clienteDeAuth();
      const r =
        modo === "entrar"
          ? await entrar(cliente, email, senha)
          : modo === "cadastro"
            ? await cadastrar(cliente, email, senha, nome, nick, nickLivre)
            : await recuperarSenha(cliente, email);

      if (r.erro) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setErro(r.erro);
        return;
      }

      // ---------- o sucesso do cadastro e o da recuperação não fecham a tela ----------
      // Nos dois, o próximo passo é a caixa de entrada da pessoa, e não este
      // app. Sair da tela sem dizer isso deixaria alguém esperando que algo
      // acontecesse aqui. O login, sim, fecha: a sessão chega pelo
      // `onAuthStateChange` e o layout troca a tela.
      if (modo === "cadastro") {
        setAviso("Conta criada. Confira seu e-mail se for pedido, e depois entre.");
        setModo("entrar");
        setSenha("");
      } else if (modo === "recuperar") {
        setAviso("Link enviado. Troque a senha pelo link e volte aqui para entrar.");
        setModo("entrar");
      }
    } catch (erroInesperado) {
      registrar.erro("a entrada falhou de um jeito não previsto", erroInesperado);
      setErro("Não foi possível continuar. Tente de novo.");
    } finally {
      emCurso.current = false;
      setOcupado(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: espaco.folgado,
          paddingTop: inserções.top + espaco.bloco,
          paddingBottom: inserções.bottom + espaco.bloco,
          gap: espaco.folgado,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: "center", gap: espaco.apertado }}>
          <Marca tamanho={30} />
          <Text
            style={{
              fontFamily: familias.corpo,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
              textAlign: "center",
            }}
          >
            A sua estante, no bolso.
          </Text>
        </View>

        <Cartao>
          <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
            <Text
              style={{
                fontFamily: familias.display,
                fontSize: tipografia.secao.tamanho,
                color: cor.ink,
              }}
            >
              {TITULO[modo]}
            </Text>

            {modo === "cadastro" ? (
              <Campo
                valor={nome}
                aoMudar={setNome}
                rotulo="Seu nome"
                dica="Como quer ser chamado"
                autoCapitalize="words"
              />
            ) : null}

            {modo === "cadastro" ? (
              <Campo
                valor={nick}
                aoMudar={(v) => setNick(limparNick(v))}
                rotulo="@nick"
                dica="Seu endereço: de 3 a 20 letras, números ou _"
                autoCapitalize="none"
                autoComplete="username-new"
              />
            ) : null}

            <Campo
              valor={email}
              aoMudar={setEmail}
              rotulo="E-mail"
              dica="voce@exemplo.com"
              teclado="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />

            {modo === "recuperar" ? null : (
              <View style={{ gap: espaco.respiro }}>
                {/* O "Ver" se alinha pela BASE: centrado no bloco do rótulo
                    mais o campo, ele subia e sobrava do campo (primeiro APK,
                    Passo 16a). */}
                <View
                  style={{ flexDirection: "row", alignItems: "flex-end", gap: espaco.apertado }}
                >
                  <View style={{ flex: 1 }}>
                    <Campo
                      valor={senha}
                      aoMudar={setSenha}
                      rotulo="Senha"
                      dica="Sua senha"
                      segredo={!verSenha}
                      autoCapitalize="none"
                      autoComplete={modo === "cadastro" ? "new-password" : "current-password"}
                    />
                  </View>
                  <Pressable
                    onPress={() => setVerSenha(!verSenha)}
                    accessibilityRole="button"
                    accessibilityLabel={verSenha ? "Esconder a senha" : "Mostrar a senha"}
                    accessibilityState={{ checked: verSenha }}
                    style={{
                      minWidth: 56,
                      minHeight: 48,
                      justifyContent: "center",
                      alignItems: "center",
                      borderWidth: borda.padrao,
                      borderColor: cor.ink,
                      borderRadius: raio.pequeno,
                      backgroundColor: cor.surface,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: familias.corpoBold,
                        fontSize: 12,
                        color: cor.ink,
                      }}
                    >
                      {verSenha ? "Ocultar" : "Ver"}
                    </Text>
                  </Pressable>
                </View>
                {modo === "cadastro" ? (
                  <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
                    {DICA_SENHA}
                  </Text>
                ) : null}
              </View>
            )}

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

            {aviso ? (
              <Text
                accessibilityRole="alert"
                style={{
                  fontFamily: familias.corpoSemibold,
                  fontSize: tipografia.meta.tamanho,
                  color: cor.green,
                  lineHeight: 19,
                }}
              >
                {aviso}
              </Text>
            ) : null}

            {/* O nome fica enquanto a roda gira: sem ele, o leitor de tela
                diria só "botão" (Passo 14c, ADR 0050). */}
            <Pressable
              onPress={() => void enviar()}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityLabel={BOTAO[modo]}
              accessibilityState={{ disabled: ocupado, busy: ocupado }}
              style={{
                minHeight: 52,
                justifyContent: "center",
                alignItems: "center",
                borderWidth: borda.padrao,
                borderColor: cor.ink,
                borderRadius: raio.pequeno,
                backgroundColor: ocupado ? cor.disabledBg : cor.red,
              }}
            >
              {ocupado ? (
                <ActivityIndicator color={cor.ink} />
              ) : (
                <Text
                  style={{
                    fontFamily: familias.display,
                    fontSize: 16,
                    color: cor.sobreRed,
                  }}
                >
                  {BOTAO[modo]}
                </Text>
              )}
            </Pressable>
          </View>
        </Cartao>

        <View style={{ gap: espaco.apertado, alignItems: "center" }}>
          {modo === "entrar" ? (
            <>
              <Link texto="Criar uma conta" aoTocar={() => trocarModo("cadastro")} />
              <Link texto="Esqueci a senha" aoTocar={() => trocarModo("recuperar")} />
            </>
          ) : (
            <Link texto="Já tenho conta" aoTocar={() => trocarModo("entrar")} />
          )}
        </View>

        <Text
          style={{
            fontSize: tipografia.meta.tamanho,
            color: cor.muted,
            textAlign: "center",
            lineHeight: 19,
          }}
        >
          {/* Passo 12k (ADR 0047): os dois documentos com link, e não só o
              nome do site — é aqui que a pessoa aceita os dois. */}
          Ao criar conta você aceita os{" "}
          <Text
            accessibilityRole="link"
            onPress={() =>
              void Linking.openURL(urlDe("termos")).catch((e: unknown) =>
                registrar.aviso("não deu para abrir um documento do site", e)
              )
            }
            style={{ textDecorationLine: "underline", color: cor.ink }}
          >
            Termos de uso
          </Text>{" "}
          e a{" "}
          <Text
            accessibilityRole="link"
            onPress={() =>
              void Linking.openURL(urlDe("privacidade")).catch((e: unknown) =>
                registrar.aviso("não deu para abrir um documento do site", e)
              )
            }
            style={{ textDecorationLine: "underline", color: cor.ink }}
          >
            Política de privacidade
          </Text>
          .
        </Text>
      </ScrollView>
    </View>
  );
}

function Link({ texto, aoTocar }: { texto: string; aoTocar: () => void }) {
  const { cor } = useTema();

  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: espaco.padrao }}
    >
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.red }}>{texto}</Text>
    </Pressable>
  );
}

function Campo({
  valor,
  aoMudar,
  rotulo,
  dica,
  teclado,
  segredo,
  autoCapitalize,
  autoComplete,
}: {
  valor: string;
  aoMudar: (t: string) => void;
  rotulo: string;
  dica: string;
  teclado?: "email-address";
  segredo?: boolean;
  autoCapitalize?: "none" | "words";
  autoComplete?: "email" | "new-password" | "current-password" | "username-new";
}) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro }}>
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.rotulo.tamanho,
          letterSpacing: 1.1,
          textTransform: "uppercase",
          color: cor.muted,
        }}
      >
        {rotulo}
      </Text>
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        placeholder={dica}
        placeholderTextColor={cor.muted}
        accessibilityLabel={rotulo}
        keyboardType={teclado}
        secureTextEntry={segredo}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        autoCorrect={false}
        style={{
          minHeight: 48,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
          paddingHorizontal: espaco.padrao,
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
    </View>
  );
}
