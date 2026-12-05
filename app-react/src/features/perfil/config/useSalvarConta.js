import { useEffect, useState } from "react";
import { useStore } from "../../../store/useStore";
import * as perfilService from "../../../services/perfilService";
import { limparNick } from "../../../lib/helpers";
import { nickReservado } from "../../../lib/perfilPorEndereco";
import { TEXTO_NICK_RESERVADO } from "../../../lib/perfilCadastro";
import { mensagemDeAuth } from "../../../lib/erroAuth";
import { problemaNaSenha } from "../../../lib/senha";

// ---------- o que dizer quando metade passou ----------
// A conta (Auth) e o perfil (`perfis`) são dois sistemas. Quando o
// primeiro passa e o segundo falha, "Não foi possível salvar" é mentira
// sobre a senha, que já é outra — e é a mentira mais cara que esta tela
// pode contar: a pessoa fecha o app achando que a senha velha ainda
// serve. A mensagem tem de nomear o que mudou e o que não.
//
// Exportada para ser testada direto: desde que e-mail e senha moram em
// painéis diferentes, a combinação "senha E e-mail" não nasce mais de
// uma tela só — mas a função continua sabendo escrevê-la, e é o teste
// dela que garante isso.
export const avisoParcial = ({ senha, email }) => {
  // Escrito caso a caso por causa da concordância: "senha" pede
  // "alterada" e "e-mail" pede "alterado".
  const inicio =
    senha && email
      ? "sua senha e seu e-mail já foram alterados"
      : senha
        ? "sua senha já foi alterada"
        : email
          ? "seu e-mail já foi alterado"
          : "o nome da conta já foi alterado";
  return `Atenção: ${inicio}, mas o perfil (nome, @nick e bio) não foi salvo. Tente salvar de novo.`;
};

// ---------- Salvar a conta: um hook, dois painéis ----------
// O "Salvar alterações" único da aba antiga cuidava de perfil, e-mail e
// senha de uma vez. A tela se dividiu — "Sua conta" (nome, @nick, bio,
// e-mail) e "Segurança" (senha) —, mas a LÓGICA não: as regras que
// protegem a conta são uma cadeia só, e duas cópias dela divergiriam na
// primeira correção. É a mesma razão do `useFocoPreso`.
//
// O que a cadeia garante, na ordem em que garante:
//
//   1. trocar e-mail ou senha exige a senha ATUAL, conferida antes;
//   2. o @nick é conferido ANTES de mexer na conta;
//   3. Auth primeiro, `perfis` depois — e, se o segundo falhar, o aviso
//      diz o que JÁ mudou (`avisoParcial`), nunca "nada foi salvo";
//   4. o `user` da loja é relido logo depois do Auth (`setUser`);
//   5. os campos de senha são limpos depois que a conta mudou.
//
// ---------- um `salvar` só, de propósito ----------
// Cada painel chama o MESMO `salvar`, e a diferença entre eles é só
// quais campos estão na tela. O painel de Segurança, portanto, também
// grava nome/@nick/bio — com os valores que já estão na loja, ou seja,
// sem mudar nada. Foi considerado um `salvarSenha` separado, que só
// falasse com o Auth; caiu porque o passo 3 acima deixa de fazer
// sentido sem a gravação do perfil depois dele, e é justamente esse
// passo que o `config-sucesso-parcial.test.jsx` guarda.
export function useSalvarConta() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const setUser = useStore((s) => s.setUser);

  const [nome, setNome] = useState(user?.user_metadata?.display_name || "");
  const [nick, setNick] = useState(perfil?.username || "");
  const [bio, setBio] = useState(perfil?.bio || "");
  const [email, setEmail] = useState(user?.email || "");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [nova, setNova] = useState("");
  const [nova2, setNova2] = useState("");
  const [salvando, setSalvando] = useState(false);
  // A conta mudou e o perfil não (ver `avisoParcial`). Enquanto valer, o
  // "Salvar" de Segurança fica aceso mesmo com os campos vazios: é o
  // único caminho para a segunda tentativa, que grava só o perfil.
  const [falhaParcial, setFalhaParcial] = useState(false);

  // O perfil vem do banco DEPOIS que a tela monta. Como estes campos só
  // liam o valor inicial, abrir Configurações nesse intervalo mostrava
  // @nick e bio em branco — e "Salvar alterações" gravava o branco por
  // cima da bio que estava lá. Só preenche o que ainda está vazio, para
  // nunca atropelar o que a pessoa digitou.
  useEffect(() => {
    if (!perfil) return;
    setNick((v) => v || perfil.username || "");
    setBio((v) => v || perfil.bio || "");
    setNome((v) => v || perfil.display_name || "");
  }, [perfil]);

  // ---------- há algo por salvar? ----------
  // Comparado com o que a LOJA tem agora, e não com o valor inicial dos
  // campos: quando o perfil chega tarde e o efeito acima preenche o
  // @nick, isso não é alteração da pessoa. Senha digitada conta —
  // voltar ao índice com uma senha nova no campo é perder trabalho.
  const referencia = {
    nome: user?.user_metadata?.display_name || perfil?.display_name || "",
    nick: perfil?.username || "",
    bio: perfil?.bio || "",
    email: user?.email || "",
  };
  const sujo =
    nome !== referencia.nome ||
    nick !== referencia.nick ||
    bio !== referencia.bio ||
    email !== referencia.email ||
    Boolean(senhaAtual || nova || nova2);

  const trocandoEmail = Boolean(email.trim() && email.trim() !== user?.email);

  const salvar = async () => {
    if (!nome.trim()) {
      mostrarToast("O nome de usuário não pode ficar vazio.");
      return;
    }

    // ---------- a senha atual guarda as duas trocas ----------
    // Trocar o e-mail muda para onde vai a recuperação de senha, ou
    // seja, muda quem pode reentrar na conta. Isso pedia a senha atual
    // tanto quanto trocar a senha pede — e não pedia.
    if (nova || nova2 || trocandoEmail) {
      // A regra mora em lib/senha.js e espelha a do servidor. Aqui só
      // havia o tamanho — e com "Letters and digits" ligado no painel,
      // uma senha só de letras passava por esta tela e era recusada lá,
      // depois da viagem.
      if (nova || nova2) {
        const problema = problemaNaSenha(nova);
        if (problema) {
          mostrarToast(problema);
          return;
        }
        if (nova !== nova2) {
          mostrarToast("As senhas não conferem.");
          return;
        }
      }
      if (!senhaAtual) {
        mostrarToast("Digite a senha atual para confirmar a troca.");
        return;
      }
      const ok = await perfilService.conferirSenha(user.email, senhaAtual);
      if (!ok) {
        mostrarToast("Senha atual incorreta.");
        return;
      }
    }

    setSalvando(true);
    // Qual etapa da conta já passou quando o perfil falhar. Ver o
    // comentário depois do `atualizarConta`.
    let contaFeita = null;
    try {
      // O @nick é conferido ANTES de mexer na conta. Ao contrário, uma
      // troca de senha já tinha ido para o servidor quando o nick vinha
      // ocupado — a mensagem dizia só "@ já está em uso" e a pessoa saía
      // achando que nada havia mudado, mas a senha era outra.
      const campos = { display_name: nome.trim(), bio: bio.trim().slice(0, 300) };
      const limpo = limparNick(nick);
      if (limpo && limpo !== (perfil?.username || "")) {
        if (limpo.length < 3) {
          mostrarToast("O @nick precisa ter ao menos 3 caracteres.");
          return;
        }
        // Só na TROCA: quem já tinha um destes @nicks continua com ele
        // (e só não ganha o link curto). Ver lib/perfilPorEndereco.js.
        if (nickReservado(limpo)) {
          mostrarToast(TEXTO_NICK_RESERVADO(limpo));
          return;
        }
        if (!(await perfilService.nickDisponivel(limpo))) {
          mostrarToast(`O @${limpo} já está em uso — escolha outro.`);
          return;
        }
        campos.username = limpo;
      }

      const atualizado = await perfilService.atualizarConta({
        displayName: nome.trim(),
        novoEmail: trocandoEmail ? email.trim() : undefined,
        novaSenha: nova || undefined,
      });

      // ---------- daqui para baixo a CONTA já mudou ----------
      // Auth e `perfis` são dois sistemas e não uma transação. Se a
      // gravação do perfil falhar agora, a senha e o e-mail já foram —
      // e o `catch` dizia "Não foi possível salvar", que a pessoa lê
      // como "nada mudou". Ela saía sem saber que a senha era outra.
      contaFeita = { senha: !!nova, email: trocandoEmail };
      // Reler o Auth: o `user` da loja ainda tem o nome antigo, e a tela
      // toda se desenha a partir dele.
      if (atualizado) setUser(atualizado);
      // E limpar os campos de senha: numa segunda tentativa, `senhaAtual`
      // já é a senha ANTIGA — a conferência recusaria com "Senha atual
      // incorreta", e a pessoa não teria como entender por quê.
      setSenhaAtual("");
      setNova("");
      setNova2("");

      setPerfil(await perfilService.salvarPerfil(user.id, campos));
      setFalhaParcial(false);
      mostrarToast(
        trocandoEmail
          ? "Perfil atualizado! Confira seu e-mail antigo para confirmar a troca."
          : nova
            ? "Perfil e senha atualizados!"
            : "Perfil atualizado!"
      );
    } catch (e) {
      // A tradução do "same password" morava aqui, escrita à mão, e só
      // aqui — a tela de entrada mostrava o inglês cru. Agora as duas
      // passam por lib/erroAuth.js, que é onde entrou também a recusa de
      // senha vazada. Ver o cabeçalho de lá.
      if (contaFeita) setFalhaParcial(true);
      mostrarToast(
        contaFeita ? avisoParcial(contaFeita) : mensagemDeAuth(e, "Não foi possível salvar.")
      );
    } finally {
      setSalvando(false);
    }
  };

  return {
    campos: { nome, nick, bio, email, senhaAtual, nova, nova2 },
    setNome,
    setNick,
    setBio,
    setEmail,
    setSenhaAtual,
    setNova,
    setNova2,
    salvando,
    sujo,
    falhaParcial,
    trocandoEmail,
    salvar,
  };
}
