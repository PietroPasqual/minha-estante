import { Stack, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { AvisoDoFormulario, BotaoDeAcao, Campo } from "@/componentes/Formulario";
import { Tela } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { espaco, tipografia } from "@/design/tokens";
import {
  LIMITE_BIO,
  LIMITE_NICK,
  LIMITE_NOME,
  garantirPerfil,
  lerDadosDaConta,
  limparNick,
  salvarDadosDaConta,
  type DadosDaConta,
} from "@/recursos/perfil/conta";
import { clienteDaConta, metadadosDoLogin, nomeDaSessao } from "@/recursos/perfil/contexto";
import { registrar } from "@/seguranca/logger";

// ---------- "Editar nome, @nick e bio" (Passo 16n, ADR 0068) ----------
// O painel "Sua conta" do site, sem o e-mail (a troca dele confirma por
// link, e o link volta para o site). Os campos começam com o que o
// servidor tem; "Salvar" só acende quando algo mudou.
export default function EditarConta() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [antes, setAntes] = useState<DadosDaConta | null>(null);
  const [falhaDeLeitura, setFalhaDeLeitura] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [nick, setNick] = useState("");
  const [bio, setBio] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  const emCurso = useRef(false);

  useEffect(() => {
    if (!userId) return undefined;
    let viva = true;
    void (async () => {
      try {
        const doLogin = await nomeDaSessao();
        const nomeLogin = typeof doLogin === "string" ? doLogin : null;
        let dados = await lerDadosDaConta(clienteDaConta(), userId, nomeLogin);
        if (!dados) {
          // Conta sem perfil: ele nasce aqui, com o que o cadastro guardou.
          await garantirPerfil(clienteDaConta(), userId, await metadadosDoLogin());
          dados = await lerDadosDaConta(clienteDaConta(), userId, nomeLogin);
        }
        if (!viva) return;
        if (!dados) {
          setFalhaDeLeitura("Não deu para criar o seu perfil agora. Confira a internet e volte.");
          return;
        }
        setAntes(dados);
        setNome(dados.nome);
        setNick(dados.nick);
        setBio(dados.bio);
      } catch (e) {
        registrar.aviso("não deu para ler a conta", e);
        if (viva) setFalhaDeLeitura("Não deu para ler a sua conta. Confira a internet e volte.");
      }
    })();
    return () => {
      viva = false;
    };
  }, [userId]);

  const mudou =
    antes !== null &&
    (nome.trim() !== antes.nome || limparNick(nick) !== antes.nick || bio.trim() !== antes.bio);

  const salvar = async () => {
    if (!userId || !antes || emCurso.current) return;
    emCurso.current = true;
    setSalvando(true);
    setAviso(null);
    try {
      const r = await salvarDadosDaConta(clienteDaConta(), userId, antes, { nome, nick, bio });
      if (r.estado === "salvo") {
        setAntes(r.dados);
        setNome(r.dados.nome);
        setNick(r.dados.nick);
        setBio(r.dados.bio);
        setAviso({ texto: "Perfil atualizado.", erro: false });
      } else {
        // No parcial, o nome do login já é o novo: a segunda tentativa
        // compara com ele.
        if (r.estado === "parcial") setAntes({ ...antes, nome: nome.trim() });
        setAviso({ texto: r.mensagem, erro: true });
      }
    } catch (e) {
      registrar.aviso("não deu para salvar a conta", e);
      setAviso({
        texto: "Não foi possível salvar. Confira a internet e tente de novo.",
        erro: true,
      });
    } finally {
      emCurso.current = false;
      setSalvando(false);
    }
  };

  return (
    <Tela titulo="Sua conta">
      <Stack.Screen options={{ title: "Sua conta" }} />
      <Text style={{ fontSize: tipografia.meta.tamanho, lineHeight: 20, color: cor.muted }}>
        O nome, o @nick e a bio aparecem no seu perfil, no feed e para quem te procura.
      </Text>
      {falhaDeLeitura ? (
        <AvisoDoFormulario texto={falhaDeLeitura} erro />
      ) : !antes ? (
        <ActivityIndicator color={cor.ink} accessibilityLabel="Carregando" />
      ) : (
        <View style={{ gap: espaco.folgado }}>
          <Campo
            rotulo="Nome"
            value={nome}
            onChangeText={setNome}
            maxLength={LIMITE_NOME}
            autoComplete="name"
            autoCapitalize="words"
            editable={!salvando}
          />
          <Campo
            rotulo="@nick"
            dica="Letras sem acento, números e _ (de 3 a 20)."
            value={nick}
            onChangeText={(v) => setNick(limparNick(v))}
            maxLength={LIMITE_NICK}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            editable={!salvando}
          />
          <Campo
            rotulo="Bio"
            contador={`${bio.length}/${LIMITE_BIO}`}
            value={bio}
            onChangeText={setBio}
            maxLength={LIMITE_BIO}
            multiline
            editable={!salvando}
          />
          <AvisoDoFormulario texto={aviso?.texto ?? null} erro={aviso?.erro ?? false} />
          <BotaoDeAcao
            rotulo="Salvar alterações"
            aoTocar={() => void salvar()}
            ocupado={salvando}
            desligado={!mudou}
          />
          <BotaoDeAcao rotulo="Voltar" discreto aoTocar={() => router.back()} />
        </View>
      )}
    </Tela>
  );
}
