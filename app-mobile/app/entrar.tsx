import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ComponentType, type RefObject } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconeGlobo, IconeLivroAberto, IconeCaixa } from "@/componentes/Icones";
import { Marca } from "@/componentes/Marca";
import { Cartao } from "@/componentes/Cartao";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { DICA_SENHA } from "@/nucleo/auth/senha";
import { urlDe } from "@/nucleo/sobre";
import { useConferenciaDoNick, type EstadoDoNick } from "@/recursos/auth/conferenciaDoNick";
import { clienteDeAuth, nickLivre } from "@/recursos/auth/contexto";
import {
  ESPERA_DO_REENVIO_S,
  cadastrar,
  entrar,
  recuperarSenha,
  reenviarConfirmacao,
} from "@/recursos/auth/servico";
import { limparNick } from "@/recursos/perfil/conta";
import { registrar } from "@/seguranca/logger";

type Modo = "entrar" | "cadastro" | "recuperar";

const BOTAO: Record<Modo, string> = {
  entrar: "Entrar",
  cadastro: "Criar conta",
  recuperar: "Enviar link",
};

// ---------- o que o app é, antes de pedir qualquer coisa ----------
// A tela de entrada era a primeira e a única coisa que quem baixou via, e
// não dizia o que o app faz. Três frases curtas, sem peso de botão.
const PROPOSTA: { texto: string; Icone: ComponentType<{ tamanho?: number; cor?: string }> }[] = [
  { texto: "Mangás, animes, séries e livros", Icone: IconeLivroAberto },
  { texto: "Funciona offline", Icone: IconeCaixa },
  { texto: "Sincroniza com a web", Icone: IconeGlobo },
];

// O link da confirmação: o e-mail para onde foi, e quando dá para pedir de
// novo. `null` quando não há o que confirmar.
type Confirmacao = { email: string; liberaEm: number };

export default function Entrar() {
  const { cor } = useTema();
  const inserções = useSafeAreaInsets();

  const [modo, setModo] = useState<Modo>("entrar");
  const [nome, setNome] = useState("");
  const [nick, setNick] = useState("");
  // A sugestão do @nick acompanha o nome até a pessoa mexer no campo; se
  // ela apagar tudo, a sugestão volta.
  const [nickSugerido, setNickSugerido] = useState(true);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // A trava é uma referência (ADR 0041 e 0050): o `ocupado` do toque é o
  // da última renderização, e dois toques antes de a tela redesenhar —
  // num Android fraco, centenas de milissegundos — mandavam dois pedidos.
  const emCurso = useRef(false);

  const refNick = useRef<TextInput>(null);
  const refEmail = useRef<TextInput>(null);
  const refSenha = useRef<TextInput>(null);

  const estadoDoNick = useConferenciaDoNick(nick, {
    ativo: modo === "cadastro",
    sugerido: nickSugerido,
    nickLivre,
  });

  const trocarModo = (novo: Modo) => {
    if (novo === modo) return;
    void Haptics.selectionAsync();
    setModo(novo);
    setErro(null);
    setAviso(null);
    setConfirmacao(null);
  };

  const mudarNome = (v: string) => {
    setNome(v);
    if (nickSugerido) setNick(limparNick(v));
  };

  const mudarNick = (v: string) => {
    const limpo = limparNick(v);
    setNick(limpo);
    setNickSugerido(limpo.length === 0);
  };

  const enviar = async () => {
    if (emCurso.current) return;
    // O @nick já sabido em uso não vai à rede de novo: a resposta está na
    // tela, embaixo do campo.
    if (modo === "cadastro" && estadoDoNick.tipo === "emUso") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setErro(`O @${nick} já está em uso — escolha outro.`);
      refNick.current?.focus();
      return;
    }
    emCurso.current = true;
    setOcupado(true);
    setErro(null);
    setAviso(null);
    try {
      const cliente = clienteDeAuth();

      if (modo === "entrar") {
        const r = await entrar(cliente, email, senha);
        if (r.erro) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          // Sem confirmar o e-mail, a frase sozinha não leva a lugar
          // nenhum: o cartão traz o reenvio junto.
          if (r.naoConfirmado) {
            // O mesmo e-mail guarda a espera do reenvio; outro começa do zero.
            setConfirmacao((c) =>
              c?.email === email.trim() ? c : { email: email.trim(), liberaEm: 0 }
            );
          }
          setErro(r.erro);
        }
        return;
      }

      if (modo === "cadastro") {
        const r = await cadastrar(cliente, email, senha, nome, nick, nickLivre);
        if (r.erro) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          setErro(r.erro);
          return;
        }
        // ---------- o sucesso do cadastro não fecha a tela ----------
        // Com a confirmação ligada, o próximo passo é a caixa de entrada,
        // e não este app: sair da tela sem dizer isso deixaria alguém
        // esperando. Sem ela, a sessão chega pelo `onAuthStateChange` e
        // o layout troca a tela.
        setModo("entrar");
        setSenha("");
        if (r.confirmar !== false) {
          setConfirmacao({
            email: email.trim(),
            liberaEm: Date.now() + ESPERA_DO_REENVIO_S * 1000,
          });
        }
        return;
      }

      const r = await recuperarSenha(cliente, email);
      if (r.erro) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setErro(r.erro);
        return;
      }
      setAviso("Link enviado. Troque a senha pelo link e volte aqui para entrar.");
      setModo("entrar");
    } catch (erroInesperado) {
      registrar.erro("a entrada falhou de um jeito não previsto", erroInesperado);
      setErro("Não foi possível continuar. Tente de novo.");
    } finally {
      emCurso.current = false;
      setOcupado(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: cor.paper }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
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
        <View style={{ alignItems: "center", gap: espaco.padrao }}>
          <Marca tamanho={30} />
          <View
            accessible
            accessibilityLabel={PROPOSTA.map((p) => p.texto).join(". ")}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: espaco.apertado,
            }}
          >
            {PROPOSTA.map(({ texto, Icone }) => (
              <View
                key={texto}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingVertical: 3,
                  paddingHorizontal: espaco.apertado,
                  borderRadius: raio.redondo,
                  backgroundColor: cor.surface2,
                }}
              >
                <Icone tamanho={14} cor={cor.muted} />
                <Text
                  style={{
                    fontFamily: familias.corpoSemibold,
                    fontSize: 12,
                    color: cor.muted,
                  }}
                >
                  {texto}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <Cartao>
          <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
            {modo === "recuperar" ? (
              <Text
                accessibilityRole="header"
                style={{
                  fontFamily: familias.display,
                  fontSize: tipografia.secao.tamanho,
                  color: cor.ink,
                }}
              >
                Recuperar senha
              </Text>
            ) : (
              <Segmentado modo={modo} aoTrocar={trocarModo} />
            )}

            {modo === "cadastro" ? (
              <Campo
                valor={nome}
                aoMudar={mudarNome}
                rotulo="Seu nome"
                dica="Como quer ser chamado"
                autoCapitalize="words"
                autoComplete="name"
                retorno="next"
                aoConfirmar={() => refNick.current?.focus()}
              />
            ) : null}

            {modo === "cadastro" ? (
              <View style={{ gap: espaco.respiro }}>
                <Campo
                  refCampo={refNick}
                  valor={nick}
                  aoMudar={mudarNick}
                  rotulo="@nick"
                  dica="Seu endereço: de 3 a 20 letras, números ou _"
                  autoCapitalize="none"
                  autoComplete="username-new"
                  retorno="next"
                  aoConfirmar={() => refEmail.current?.focus()}
                />
                <AvisoDoNick estado={estadoDoNick} nick={nick} />
              </View>
            ) : null}

            <Campo
              refCampo={refEmail}
              valor={email}
              aoMudar={setEmail}
              rotulo="E-mail"
              dica="voce@exemplo.com"
              teclado="email-address"
              autoCapitalize="none"
              autoComplete="email"
              retorno={modo === "recuperar" ? "done" : "next"}
              aoConfirmar={() => (modo === "recuperar" ? void enviar() : refSenha.current?.focus())}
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
                      refCampo={refSenha}
                      valor={senha}
                      aoMudar={setSenha}
                      rotulo="Senha"
                      dica="Sua senha"
                      segredo={!verSenha}
                      autoCapitalize="none"
                      autoComplete={modo === "cadastro" ? "new-password" : "current-password"}
                      retorno="done"
                      aoConfirmar={() => void enviar()}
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
                        fontSize: 13,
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

            {confirmacao ? (
              <CartaoDeConfirmacao
                // Outro e-mail é outro cartão: o "Enviamos de novo" do
                // anterior não vale para ele.
                key={confirmacao.email}
                confirmacao={confirmacao}
                aoReenviado={(liberaEm) => setConfirmacao({ ...confirmacao, liberaEm })}
              />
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
                    fontFamily: familias.corpoBold,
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
            <Link texto="Esqueci a senha" aoTocar={() => trocarModo("recuperar")} />
          ) : modo === "recuperar" ? (
            <Link texto="Já tenho conta" aoTocar={() => trocarModo("entrar")} />
          ) : null}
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
    </KeyboardAvoidingView>
  );
}

// ---------- [ Entrar | Criar conta ] ----------
// "Criar uma conta" era um link de 13px embaixo do cartão: quem chegava
// pela primeira vez precisava achar a própria porta. As duas portas agora
// têm o mesmo tamanho, no alto do cartão — o `.segmentado` da Estante.
function Segmentado({ modo, aoTrocar }: { modo: Modo; aoTrocar: (m: Modo) => void }) {
  const { cor } = useTema();
  const aba = (id: Modo, rotulo: string) => {
    const ligada = modo === id;
    return (
      <Pressable
        onPress={() => aoTrocar(id)}
        accessibilityRole="tab"
        accessibilityLabel={rotulo}
        accessibilityState={{ selected: ligada }}
        style={{
          flex: 1,
          minHeight: 44,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: ligada ? cor.ink : "transparent",
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 15,
            color: ligada ? cor.paper : cor.ink,
          }}
        >
          {rotulo}
        </Text>
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        overflow: "hidden",
      }}
    >
      {aba("entrar", "Entrar")}
      {aba("cadastro", "Criar conta")}
    </View>
  );
}

// ---------- a resposta do @nick, embaixo do campo ----------
// Não é `alert`: muda a cada letra, e o leitor de tela interromperia a
// pessoa no meio da digitação. A região viva educada fala quando ela para.
function AvisoDoNick({ estado, nick }: { estado: EstadoDoNick; nick: string }) {
  const { cor } = useTema();
  const frase =
    estado.tipo === "invalido"
      ? { texto: estado.frase, cor: cor.red }
      : estado.tipo === "conferindo"
        ? { texto: "Conferindo disponibilidade…", cor: cor.muted }
        : estado.tipo === "livre"
          ? { texto: `@${nick} disponível ✓`, cor: cor.green }
          : estado.tipo === "emUso"
            ? { texto: "Esse @nick já está em uso.", cor: cor.red }
            : null;
  if (!frase) return null;
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={{
        fontFamily: familias.corpoSemibold,
        fontSize: tipografia.meta.tamanho,
        color: frase.cor,
        lineHeight: 18,
      }}
    >
      {frase.texto}
    </Text>
  );
}

// ---------- o link foi, e para onde ----------
// "Confira seu e-mail se for pedido" deixava a dúvida de SE era pedido, e
// para qual e-mail. Agora: o endereço em destaque, e um reenvio que espera
// o mesmo minuto que o servidor exige entre um pedido e outro.
function CartaoDeConfirmacao({
  confirmacao,
  aoReenviado,
}: {
  confirmacao: Confirmacao;
  aoReenviado: (liberaEm: number) => void;
}) {
  const { cor } = useTema();
  const [agora, setAgora] = useState(() => Date.now());
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const faltam = Math.max(0, Math.ceil((confirmacao.liberaEm - agora) / 1000));

  useEffect(() => {
    if (faltam <= 0) return undefined;
    const tique = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(tique);
  }, [faltam]);

  const reenviar = async () => {
    if (enviando || faltam > 0) return;
    setEnviando(true);
    setResultado(null);
    try {
      const r = await reenviarConfirmacao(clienteDeAuth(), confirmacao.email);
      if (r.erro) {
        setResultado({ ok: false, texto: r.erro });
      } else {
        void Haptics.selectionAsync();
        setResultado({ ok: true, texto: "Enviamos de novo. Confira também o spam." });
        const momento = Date.now();
        setAgora(momento);
        aoReenviado(momento + ESPERA_DO_REENVIO_S * 1000);
      }
    } catch (e) {
      registrar.erro("o reenvio da confirmação falhou de um jeito não previsto", e);
      setResultado({ ok: false, texto: "Não foi possível reenviar. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  };

  const bloqueado = enviando || faltam > 0;
  const rotulo = enviando
    ? "Reenviando o e-mail"
    : faltam > 0
      ? `Reenviar e-mail em ${faltam}s`
      : "Reenviar e-mail";

  return (
    <View
      style={{
        gap: espaco.apertado,
        padding: espaco.padrao,
        borderWidth: borda.padrao,
        borderColor: tom(cor.green, 0.5),
        borderRadius: raio.medio,
        backgroundColor: tom(cor.green, 0.08),
      }}
    >
      <Text
        accessibilityRole="alert"
        style={{ fontSize: tipografia.meta.tamanho, color: cor.ink, lineHeight: 19 }}
      >
        <Text style={{ fontFamily: familias.corpoBold }}>Confirme seu e-mail. </Text>
        Enviamos um link para{" "}
        <Text style={{ fontFamily: familias.corpoBold }}>{confirmacao.email}</Text>. Abra o link e
        depois entre aqui.
      </Text>
      <Pressable
        onPress={() => void reenviar()}
        disabled={bloqueado}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        accessibilityState={{ disabled: bloqueado, busy: enviando }}
        style={{
          minHeight: 44,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: borda.padrao,
          borderColor: bloqueado ? cor.muted : cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 14,
            color: bloqueado ? cor.muted : cor.ink,
          }}
        >
          {rotulo}
        </Text>
      </Pressable>
      {resultado ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            fontFamily: familias.corpoSemibold,
            fontSize: tipografia.meta.tamanho,
            color: resultado.ok ? cor.green : cor.red,
          }}
        >
          {resultado.texto}
        </Text>
      ) : null}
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
  refCampo,
  valor,
  aoMudar,
  rotulo,
  dica,
  teclado,
  segredo,
  autoCapitalize,
  autoComplete,
  retorno,
  aoConfirmar,
}: {
  refCampo?: RefObject<TextInput | null>;
  valor: string;
  aoMudar: (t: string) => void;
  rotulo: string;
  dica: string;
  teclado?: "email-address";
  segredo?: boolean;
  autoCapitalize?: "none" | "words";
  autoComplete?: "email" | "name" | "new-password" | "current-password" | "username-new";
  // ---------- o "próximo" do teclado leva ao próximo campo ----------
  // Sem isso, cada campo pedia um toque fora do teclado para chegar ao
  // seguinte, e o último não enviava nada.
  retorno: "next" | "done";
  aoConfirmar: () => void;
}) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro }}>
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.meta.tamanho,
          color: cor.muted,
        }}
      >
        {rotulo}
      </Text>
      <TextInput
        ref={refCampo}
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
        returnKeyType={retorno}
        submitBehavior={retorno === "next" ? "submit" : "blurAndSubmit"}
        onSubmitEditing={aoConfirmar}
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
