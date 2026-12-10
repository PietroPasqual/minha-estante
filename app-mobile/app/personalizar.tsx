import * as Haptics from "expo-haptics";
import { Stack, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Avatar } from "@/componentes/Avatar";
import { BotoesDeImagem, SEM_PERMISSAO_DA_CAMERA } from "@/componentes/BotoesDeImagem";
import { Cartao } from "@/componentes/Cartao";
import { Esqueleto } from "@/componentes/Esqueleto";
import { AvisoDoFormulario, BotaoDeAcao, Campo } from "@/componentes/Formulario";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { tom } from "@/design/tom";
import { obraEmLeitura } from "@/nucleo/lendoAgora";
import {
  EMOJIS_SUGERIDOS,
  LIMITE_DO_STATUS,
  PRAZOS,
  prazoPorId,
  quandoVence,
  statusEmUso,
  sugestaoDaObra,
  textoDoStatusValido,
} from "@/nucleo/status";
import { useConquistasDaConta } from "@/recursos/conquistas/useConquistasDaConta";
import {
  CORES,
  molduraLiberada,
  moldurasNaGrade,
  progressoDaMoldura,
  requisitoEmTexto,
  type ContextoDaMoldura,
} from "@/recursos/molduras/catalogo";
import { guardarAparencia } from "@/recursos/perfil/aparencia";
import { tirarFoto, trocarFoto, type CampoDeFoto } from "@/recursos/perfil/fotos";
import { escolherImagem, type Origem } from "@/recursos/perfil/seletor";
import {
  cedidasDaConta,
  clienteDeFotos,
  fonteDoPerfil,
  lerBanner,
  leiturasDoPerfil,
  nomeDaSessao,
} from "@/recursos/perfil/contexto";
import {
  fraseDaFalhaDoPerfil,
  nomeDaConta,
  perfilDaConta,
  salvarAparencia,
  type CamposDaAparencia,
  type PerfilDaTela,
} from "@/recursos/perfil/servico";
import type { LinhaLocal } from "@/recursos/leituras/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- personalizar: a moldura, as cores e o status (Passo 16o, ADR 0069) ----------
// Os cartões "Foto e moldura" e "Ao lado do seu nome" das Configurações
// do site, numa tela. Cada toque grava na hora, como lá: a prévia no alto
// é o que os outros veem. A foto e o banner sobem da galeria ou da câmera.
type Aviso = {
  texto: string;
  erro: boolean;
  onde: "moldura" | "cores" | "status" | "foto" | "banner";
} | null;

export default function Personalizar() {
  const { cor, nome: tema } = useTema();
  const userId = useUserId();
  const { stats, leituras, todas } = useConquistasDaConta(userId);
  const [perfil, setPerfil] = useState<PerfilDaTela | null>(null);
  const [semPerfil, setSemPerfil] = useState<string | null>(null);
  const [nomeDoLogin, setNomeDoLogin] = useState<unknown>(null);
  const [cedidas, setCedidas] = useState<string[]>([]);
  const [recentes, setRecentes] = useState<LinhaLocal[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [emoji, setEmoji] = useState("");
  const [texto, setTexto] = useState("");
  const [prazo, setPrazo] = useState(PRAZOS[0]?.id ?? "hoje");
  const emCurso = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let viva = true;
      void perfilDaConta(fonteDoPerfil(), userId).then((r) => {
        if (!viva) return;
        if (r.origem === "servidor" && r.perfil) {
          setPerfil(r.perfil);
          const atual = statusEmUso({
            emoji: r.perfil.statusEmoji,
            texto: r.perfil.statusTexto,
            expiraEm: r.perfil.statusExpiraEm,
          });
          setEmoji(atual?.emoji ?? "");
          setTexto(atual?.texto ?? "");
          if (atual && r.perfil.statusExpiraEm === null) setPrazo("sempre");
        } else {
          setSemPerfil(
            r.origem === "servidor"
              ? "O seu perfil ainda está sendo criado. Confira a internet e volte em instantes."
              : "Para personalizar, o app precisa falar com o servidor. Confira a internet e volte."
          );
        }
      });
      void cedidasDaConta(userId).then((c) => viva && setCedidas(c));
      void nomeDaSessao().then((n) => viva && setNomeDoLogin(n));
      void lerBanner(userId).then((b) => viva && setBanner(b));
      void leiturasDoPerfil(userId).then((l) => viva && setRecentes(l));
      return () => {
        viva = false;
      };
    }, [userId])
  );

  const gravar = async (
    campos: CamposDaAparencia,
    oQue: string,
    onde: NonNullable<Aviso>["onde"]
  ) => {
    if (!userId || !perfil || emCurso.current) return false;
    emCurso.current = true;
    setSalvando(true);
    setAviso(null);
    try {
      const novo = await salvarAparencia(fonteDoPerfil(), userId, campos);
      setPerfil(novo);
      // O topo das abas e o Perfil desenham a mesma (ADR 0067).
      guardarAparencia(userId, { origem: "servidor", perfil: novo });
      void Haptics.selectionAsync();
      return true;
    } catch (e) {
      registrar.aviso(`não deu para salvar ${oQue}`, e);
      setAviso({ texto: fraseDaFalhaDoPerfil(e, oQue), erro: true, onde });
      return false;
    } finally {
      emCurso.current = false;
      setSalvando(false);
    }
  };

  // Escolhe no aparelho, sobe, e só então troca o que a tela mostra.
  const trocarImagem = async (campo: CampoDeFoto, origem: Origem) => {
    if (!userId || !perfil || emCurso.current) return;
    const onde = campo === "avatar_url" ? "foto" : "banner";
    emCurso.current = true;
    setSalvando(true);
    setAviso(null);
    try {
      const e = await escolherImagem(origem, campo === "avatar_url" ? [1, 1] : [3, 1]);
      if (e.estado === "cancelada") return;
      if (e.estado === "sem-permissao") {
        setAviso({ texto: SEM_PERMISSAO_DA_CAMERA, erro: true, onde });
        return;
      }
      const r = await trocarFoto(clienteDeFotos(), campo, userId, e.imagem);
      if (r.estado === "erro") {
        setAviso({ texto: r.mensagem, erro: true, onde });
        return;
      }
      aplicarImagem(campo, r.url, onde === "foto" ? "Foto atualizada." : "Banner atualizado.");
    } catch (e) {
      registrar.aviso("não deu para trocar a imagem do perfil", e);
      setAviso({ texto: "Não foi possível trocar a imagem. Tente de novo.", erro: true, onde });
    } finally {
      emCurso.current = false;
      setSalvando(false);
    }
  };

  const tirarImagem = async (campo: CampoDeFoto) => {
    if (!userId || !perfil || emCurso.current) return;
    const onde = campo === "avatar_url" ? "foto" : "banner";
    emCurso.current = true;
    setSalvando(true);
    setAviso(null);
    try {
      const r = await tirarFoto(clienteDeFotos(), campo, userId);
      if (r.estado === "erro") setAviso({ texto: r.mensagem, erro: true, onde });
      else aplicarImagem(campo, null, onde === "foto" ? "Foto tirada." : "Banner tirado.");
    } finally {
      emCurso.current = false;
      setSalvando(false);
    }
  };

  const aplicarImagem = (campo: CampoDeFoto, url: string | null, texto: string) => {
    if (!userId || !perfil) return;
    if (campo === "banner_url") setBanner(url);
    else {
      const novo = { ...perfil, foto: url };
      setPerfil(novo);
      guardarAparencia(userId, { origem: "servidor", perfil: novo });
    }
    void Haptics.selectionAsync();
    setAviso({ texto, erro: false, onde: campo === "avatar_url" ? "foto" : "banner" });
  };

  const fraco = { fontSize: tipografia.meta.tamanho, lineHeight: 20, color: cor.muted };
  const avisoEm = (onde: NonNullable<Aviso>["onde"]) =>
    aviso?.onde === onde ? <AvisoDoFormulario texto={aviso.texto} erro={aviso.erro} /> : null;

  if (semPerfil) {
    return (
      <Tela titulo="Personalizar">
        <Stack.Screen options={{ title: "Personalizar" }} />
        <AvisoDoFormulario texto={semPerfil} erro />
      </Tela>
    );
  }
  if (!perfil) {
    return (
      <Tela titulo="Personalizar">
        <Stack.Screen options={{ title: "Personalizar" }} />
        <View accessible accessibilityLabel="Carregando" style={{ gap: espaco.padrao }}>
          <Cartao discreto>
            <View
              style={{
                padding: espaco.folgado,
                flexDirection: "row",
                alignItems: "center",
                gap: espaco.folgado,
              }}
            >
              <Esqueleto largura={76} altura={76} arredondamento={raio.medio} />
              <View style={{ flex: 1, gap: espaco.apertado }}>
                <Esqueleto largura="40%" altura={12} arredondamento={raio.pequeno} />
                <Esqueleto largura="70%" altura={24} arredondamento={raio.pequeno} />
                <Esqueleto largura="55%" altura={16} arredondamento={raio.pequeno} />
              </View>
            </View>
          </Cartao>
          <Esqueleto largura="40%" altura={20} arredondamento={raio.pequeno} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ flexBasis: "47%", flexGrow: 1 }}>
                <Esqueleto altura={52} arredondamento={raio.medio} />
              </View>
            ))}
          </View>
        </View>
      </Tela>
    );
  }

  const nome = nomeDaConta(nomeDoLogin, perfil);
  const ctx: ContextoDaMoldura = { stats, leituras, cedidas, guardada: perfil.moldura };
  const statusAtual = statusEmUso({
    emoji: perfil.statusEmoji,
    texto: perfil.statusTexto,
    expiraEm: perfil.statusExpiraEm,
  });
  const sugestao = sugestaoDaObra(obraEmLeitura(todas ?? [], recentes, null));
  const textoOk = !texto || textoDoStatusValido(texto);
  const podePublicar = Boolean(emoji || texto) && textoOk && !salvando;

  const publicar = async () => {
    if (!podePublicar) return;
    const ok = await gravar(
      {
        status_emoji: emoji || null,
        status_texto: texto.trim() || null,
        status_expira_em: prazoPorId(prazo)?.calcular() ?? null,
      },
      "o status",
      "status"
    );
    if (ok) setAviso({ texto: "Status publicado.", erro: false, onde: "status" });
  };

  const tirarStatus = async () => {
    const ok = await gravar(
      { status_emoji: null, status_texto: null, status_expira_em: null },
      "o status",
      "status"
    );
    if (ok) {
      setEmoji("");
      setTexto("");
      setAviso({ texto: "Status tirado.", erro: false, onde: "status" });
    }
  };

  return (
    <Tela titulo="Personalizar">
      <Stack.Screen options={{ title: "Personalizar" }} />

      {/* ---------- a prévia ---------- */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: espaco.folgado,
          borderWidth: borda.padrao,
          borderColor: tom(cor.red, 0.35),
          borderRadius: raio.grande,
          backgroundColor: cor.surface,
          padding: espaco.folgado,
        }}
      >
        <View style={{ margin: perfil.moldura ? 19 : 0 }}>
          <Avatar tamanho={76} nome={nome} aparencia={perfil} espessura={borda.enfase} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            testID="rotulo-da-previa"
            style={{
              fontFamily: tipografia.rotulo.familia,
              fontSize: tipografia.rotulo.tamanho,
              lineHeight: tipografia.rotulo.entrelinha,
              letterSpacing: tipografia.rotulo.espacamento,
              textTransform: "uppercase",
              color: cor.red,
            }}
          >
            Prévia do perfil
          </Text>
          <Text style={{ fontFamily: familias.display, fontSize: 24, color: cor.ink }}>{nome}</Text>
          {statusAtual ? (
            <View
              testID="status-da-previa"
              style={{
                alignSelf: "flex-start",
                borderLeftWidth: borda.enfase,
                borderLeftColor: cor.red,
                borderRadius: raio.pequeno,
                backgroundColor: cor.surface2,
                paddingHorizontal: espaco.apertado,
                paddingVertical: espaco.respiro,
              }}
            >
              <Text style={{ fontSize: 14, color: cor.ink }}>
                {[statusAtual.emoji, statusAtual.texto].filter(Boolean).join(" ")}
              </Text>
            </View>
          ) : (
            <Text style={fraco}>Sem status</Text>
          )}
          <Text style={fraco}>Assim os outros veem você.</Text>
        </View>
      </View>

      {/* ---------- a foto e o banner ---------- */}
      <TituloDeSecao>Foto e banner</TituloDeSecao>
      <Text style={fraco}>Da galeria ou na hora, com recorte. JPG, PNG ou WebP, até 5 MB.</Text>
      <BotoesDeImagem
        desligado={salvando}
        rotuloDaGaleria="Trocar a foto"
        aoEscolher={(o) => void trocarImagem("avatar_url", o)}
      />
      {perfil.foto ? (
        <Opcao
          rotulo="Tirar a foto"
          ligada={false}
          desligada={salvando}
          aoTocar={() => void tirarImagem("avatar_url")}
        />
      ) : null}
      {avisoEm("foto")}
      <Text style={fraco}>{banner ? "Você tem um banner." : "Sem banner."}</Text>
      <BotoesDeImagem
        desligado={salvando}
        rotuloDaGaleria="Trocar o banner"
        aoEscolher={(o) => void trocarImagem("banner_url", o)}
      />
      {banner ? (
        <Opcao
          rotulo="Tirar o banner"
          ligada={false}
          desligada={salvando}
          aoTocar={() => void tirarImagem("banner_url")}
        />
      ) : null}
      {avisoEm("banner")}

      {/* ---------- a moldura ---------- */}
      <TituloDeSecao>Moldura</TituloDeSecao>
      <Text style={fraco}>
        Em volta da sua foto, no seu perfil e para quem te vê. As trancadas abrem com conquistas e
        sequências de leitura.
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        <Opcao
          rotulo="Sem moldura"
          ligada={!perfil.moldura}
          desligada={salvando}
          aoTocar={() => void gravar({ moldura: null }, "a moldura", "moldura")}
        />
        {moldurasNaGrade(cedidas, perfil.moldura).map((m) => {
          const liberada = molduraLiberada(m, ctx);
          const p = liberada ? null : progressoDaMoldura(m, ctx);
          return (
            <Opcao
              key={m.id}
              rotulo={m.nome}
              ligada={perfil.moldura === m.id}
              trancada={!liberada}
              progresso={p}
              detalhe={
                liberada ? null : `${requisitoEmTexto(m)}${p ? ` (${p.atual}/${p.alvo})` : ""}`
              }
              desligada={salvando || !liberada}
              aoTocar={() => void gravar({ moldura: m.id }, "a moldura", "moldura")}
            />
          );
        })}
      </View>
      {avisoEm("moldura")}

      {/* ---------- as cores ---------- */}
      {perfil.moldura ? (
        <>
          <TituloDeSecao>Cor da moldura</TituloDeSecao>
          <Text style={fraco}>Sem escolher, ela usa a cor de destaque do seu perfil.</Text>
          <Cores
            escolhida={perfil.corDaMoldura}
            padrao="A do perfil"
            tema={tema}
            desligada={salvando}
            aoEscolher={(id) => void gravar({ moldura_cor: id }, "a cor da moldura", "cores")}
          />
        </>
      ) : null}
      <TituloDeSecao>Cor do perfil</TituloDeSecao>
      <Text style={fraco}>O destaque do seu perfil no site e da sua moldura.</Text>
      <Cores
        escolhida={perfil.corDestaque}
        padrao="Padrão"
        tema={tema}
        desligada={salvando}
        aoEscolher={(id) => void gravar({ cor_destaque: id }, "a cor do perfil", "cores")}
      />
      {avisoEm("cores")}

      {/* ---------- o status ---------- */}
      <TituloDeSecao>Status</TituloDeSecao>
      <Text style={fraco}>
        Uma frase curta ao lado do seu nome. Ela some sozinha quando o prazo acaba
        {statusAtual ? ` (a de agora ${quandoVence(perfil.statusExpiraEm)})` : ""}.
      </Text>
      {sugestao ? (
        <Opcao
          rotulo={`${sugestao.emoji} ${sugestao.texto}`}
          ligada={false}
          solta
          desligada={salvando}
          aoTocar={() => {
            setEmoji(sugestao.emoji);
            setTexto(sugestao.texto);
          }}
        />
      ) : null}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Emoji do status"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
      >
        {EMOJIS_SUGERIDOS.map((e) => (
          <Pressable
            key={e}
            onPress={() => setEmoji(emoji === e ? "" : e)}
            accessibilityRole="radio"
            accessibilityLabel={`Emoji ${e}`}
            accessibilityState={{ checked: emoji === e }}
            style={{
              width: 48,
              height: 48,
              borderWidth: borda.padrao,
              borderColor: emoji === e ? cor.red : cor.ink,
              borderRadius: raio.medio,
              overflow: "hidden",
            }}
          >
            {({ pressed }) => (
              <View
                testID={`fundo-do-emoji-${e}`}
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    emoji === e ? tom(cor.red, 0.14) : pressed ? cor.surface2 : cor.surface,
                }}
              >
                <Text style={{ fontSize: 22 }}>{e}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>
      <Campo
        rotulo="Frase"
        contador={`${texto.length}/${LIMITE_DO_STATUS}`}
        value={texto}
        onChangeText={(t) => setTexto(t.replace(/[\n\r]/g, " "))}
        maxLength={LIMITE_DO_STATUS}
        placeholder="lendo no ônibus"
        editable={!salvando}
      />
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Prazo do status"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
      >
        {PRAZOS.map((p) => (
          <Opcao
            key={p.id}
            rotulo={p.nome}
            ligada={prazo === p.id}
            papel="radio"
            desligada={salvando}
            aoTocar={() => setPrazo(p.id)}
          />
        ))}
      </View>
      {avisoEm("status")}
      <BotaoDeAcao
        rotulo="Publicar status"
        aoTocar={() => void publicar()}
        ocupado={salvando}
        desligado={!podePublicar}
      />
      {statusAtual ? (
        <BotaoDeAcao rotulo="Tirar o status" discreto aoTocar={() => void tirarStatus()} />
      ) : null}
    </Tela>
  );
}

// O botão de escolha da tela: aceso, a borda e o fundo do destaque;
// trancado, o cadeado e como se ganha, embaixo do nome.
function Opcao({
  rotulo,
  ligada,
  trancada = false,
  detalhe = null,
  progresso = null,
  desligada = false,
  papel = "button",
  solta = false,
  aoTocar,
}: {
  rotulo: string;
  ligada: boolean;
  trancada?: boolean;
  detalhe?: string | null;
  progresso?: { atual: number; alvo: number } | null;
  desligada?: boolean;
  papel?: "button" | "radio";
  // Fora da grade (a sugestão do status): a largura do texto, e não a
  // coluna, que numa pilha vertical esticaria o botão para baixo.
  solta?: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desligada}
      accessibilityRole={papel}
      accessibilityLabel={`${rotulo}${trancada ? ", trancada" : ""}`}
      accessibilityHint={detalhe ?? undefined}
      accessibilityState={
        papel === "radio"
          ? { checked: ligada, disabled: desligada }
          : { selected: ligada, disabled: desligada }
      }
      style={{
        minHeight: 48,
        flexGrow: solta ? 0 : 1,
        flexBasis: solta ? "auto" : "47%",
        alignSelf: solta ? "flex-start" : undefined,
        borderWidth: ligada ? borda.enfase : borda.padrao,
        borderColor: ligada ? cor.red : trancada ? cor.linha : cor.ink,
        borderRadius: raio.medio,
        overflow: "hidden",
      }}
    >
      {({ pressed }) => (
        <View
          testID={`fundo-de-${rotulo}`}
          style={{
            flex: 1,
            justifyContent: "center",
            gap: 2,
            paddingHorizontal: espaco.padrao,
            paddingVertical: espaco.respiro,
            backgroundColor: ligada ? tom(cor.red, 0.12) : pressed ? cor.surface2 : cor.surface,
            opacity: trancada ? 0.75 : 1,
          }}
        >
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 14,
              color: trancada ? cor.muted : cor.ink,
              textAlign: "left",
            }}
          >
            {trancada ? `🔒 ${rotulo}` : rotulo}
          </Text>
          {/* Sem limite de linhas: o fim da dica é o progresso ("1792/2500"), e
          num celular de 360 o limite de 3 cortava justo ele (Passo 16t). */}
          {detalhe ? (
            <Text style={{ fontSize: 13, lineHeight: 18, color: cor.muted }}>{detalhe}</Text>
          ) : null}
          {trancada && progresso && progresso.alvo > 0 ? (
            <View
              testID={`progresso-de-${rotulo}`}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                height: 4,
                marginTop: espaco.respiro,
                borderRadius: raio.pequeno,
                backgroundColor: cor.linha,
                overflow: "hidden",
              }}
            >
              <View
                testID={`preenchimento-de-${rotulo}`}
                style={{
                  width: `${Math.min(100, Math.round((progresso.atual / progresso.alvo) * 100))}%`,
                  height: "100%",
                  backgroundColor: cor.gold,
                }}
              />
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

// A paleta do site: a bolinha na cor do tema de quem olha e o nome.
function Cores({
  escolhida,
  padrao,
  tema,
  desligada,
  aoEscolher,
}: {
  escolhida: string | null;
  padrao: string;
  tema: "claro" | "escuro";
  desligada: boolean;
  aoEscolher: (id: string | null) => void;
}) {
  const { cor } = useTema();
  const chip = (id: string | null, nome: string, tinta: string | null) => {
    const ligada = escolhida === id;
    return (
      <Pressable
        key={id ?? "padrao"}
        onPress={() => aoEscolher(id)}
        disabled={desligada}
        accessibilityRole="radio"
        accessibilityLabel={nome}
        accessibilityState={{ checked: ligada, disabled: desligada }}
        style={{
          minHeight: 44,
          flexBasis: "47%",
          flexGrow: 1,
          borderWidth: ligada ? borda.enfase : borda.padrao,
          borderColor: ligada ? cor.red : cor.ink,
          borderRadius: raio.medio,
          overflow: "hidden",
        }}
      >
        {({ pressed }) => (
          <View
            testID={`fundo-da-cor-${nome}`}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 10,
              backgroundColor: ligada ? tom(cor.red, 0.12) : pressed ? cor.surface2 : cor.surface,
            }}
          >
            {tinta ? (
              <View
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: tinta,
                  borderWidth: 1,
                  borderColor: cor.linha,
                }}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                flexShrink: 1,
                fontFamily: familias.corpoBold,
                fontSize: 13,
                color: cor.ink,
              }}
            >
              {nome}
            </Text>
          </View>
        )}
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
    >
      {CORES.map((c) => chip(c.id, c.nome, c.moldura?.cor ?? c[tema]))}
      {chip(null, padrao, null)}
    </View>
  );
}
