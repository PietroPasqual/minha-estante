import { useEffect, useState } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import * as perfilService from "../services/perfilService";
import * as avatarService from "../services/avatarService";
import { lerCache, gravarCache } from "../lib/cache";
import { marcarQueJaEntrou } from "../lib/apresentacao";
import { avisoDoRelogio, erroDoRelogio } from "../lib/sessaoRecusada";

// Uma vez por abertura do app: o relógio não conserta sozinho entre uma
// renovação e outra, e o mesmo aviso a cada hora seria ruído.
let relogioAvisado = false;

// ---------- Sessão do usuário ----------
// Verifica se já há alguém logado e fica ouvindo login/logout.
export function useAuth() {
  // seletores: só `user` varia; o resto são ações de referência fixa.
  // Como este hook vive no App, assinar o estado inteiro fazia cada
  // mudança do store redesenhar a aplicação toda.
  const user = useStore((s) => s.user);
  const setUser = useStore((s) => s.setUser);
  const setPerfil = useStore((s) => s.setPerfil);
  const setMoldurasCedidas = useStore((s) => s.setMoldurasCedidas);
  const carregarObras = useStore((s) => s.carregarObras);
  const carregarSocial = useStore((s) => s.carregarSocial);
  const sincronizarMeta = useStore((s) => s.sincronizarMeta);
  const abrirRecovery = useStore((s) => s.abrirRecovery);
  const [carregandoSessao, setCarregandoSessao] = useState(true);

  useEffect(() => {
    let vivo = true;
    let recebeuEvento = false;
    sb.auth
      .getSession()
      .then(({ data }) => {
        if (!vivo || recebeuEvento) return;
        const inicial = data?.session?.user ?? null;
        if (inicial?.id !== useStore.getState().user?.id) setUser(inicial);
      })
      .catch(() => {})
      .finally(() => {
        if (vivo) setCarregandoSessao(false);
      });

    const { data: sub } = sb.auth.onAuthStateChange((evento, session) => {
      if (!vivo) return;
      recebeuEvento = true;
      setCarregandoSessao(false);
      // O Supabase entrega um objeto novo a cada evento (inclusive na
      // renovação de token, de hora em hora). Trocar o user por um objeto
      // diferente com o MESMO id fazia o app recarregar a estante e
      // recriar os canais de tempo real à toa.
      const novo = session?.user ?? null;
      const atual = useStore.getState().user;
      if (novo?.id !== atual?.id) setUser(novo);

      // chegou pelo link de "esqueci minha senha": pede a nova senha
      if (evento === "PASSWORD_RECOVERY") abrirRecovery();

      // ---------- o relógio do aparelho, medido pelo token novo ----------
      // Só na RENOVAÇÃO: é o único evento em que o token acabou de ser
      // emitido. No login restaurado ele pode ter horas, e a conta daria
      // um relógio errado que não existe. Ver lib/sessaoRecusada.js.
      if (evento === "TOKEN_REFRESHED" && !relogioAvisado) {
        const erro = erroDoRelogio(session?.access_token);
        if (erro) {
          relogioAvisado = true;
          useStore.getState().mostrarToast(avisoDoRelogio(erro));
        }
      }
    });
    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, [setUser, abrirRecovery]);

  // Ao entrar, carrega estante, perfil E social de uma vez.
  // O social precisa vir junto: sem ele o app acha que você não tem
  // amigos até abrir a aba Social — o que quebrava o botão Recomendar,
  // o ranking e os contadores das abas.
  useEffect(() => {
    if (!user) return;
    // Login, cadastro ou sessão restaurada ao reabrir o app dão no mesmo
    // aqui: as três significam "este aparelho já sabe o que é o
    // Estanty", e é o que faz a PortaDeEntrada pular a apresentação da
    // próxima vez que a pessoa deslogar e voltar.
    marcarQueJaEntrou();
    carregarObras();
    carregarSocial();
    // A meta vive no aparelho para responder na hora, e na tabela para
    // acompanhar a pessoa. Esta é a única hora em que os dois se
    // encontram — ver `sincronizarMeta` no estanteSlice.
    sincronizarMeta();

    const perfilSalvo = lerCache("perfil", user.id);
    if (perfilSalvo) setPerfil(perfilSalvo);

    // Sem o `vivo`, uma troca de conta rápida (a resposta desta busca
    // chegando DEPOIS de a pessoa já ter deslogado e entrado com outra)
    // sobrescreveria o perfil da conta nova com os dados velhos da
    // anterior — mesma corrida que `useSugestoes.js` já fecha com este
    // padrão.
    let vivo = true;
    perfilService
      .buscarPerfil(user.id)
      .then(async (p) => {
        if (!vivo) return;
        // ---------- o @nick escolhido no cadastro chega AQUI ----------
        // Ele viajou nos metadados do Auth porque a linha de `perfis`
        // não pode nascer sem sessão (ver authService.cadastrar). Esta é
        // a primeira vez que existe sessão, então é aqui que ele vira
        // linha de verdade.
        //
        // Passa uma vez só: o `reivindicarNick` devolve `null` quando
        // não há o que fazer, e depois de gravado o perfil existe e o
        // `p` deixa de ser nulo.
        const reivindicado = await perfilService.reivindicarNick(user, p);
        const perfil = reivindicado || p;
        if (!vivo) return;
        if (perfil) {
          setPerfil(perfil);
          gravarCache("perfil", user.id, perfil);
        }

        // ---------- a troca de foto que a aba anterior não terminou ----------
        // O Android derrubou a aba logo depois do envio da foto, e o
        // perfil nunca recebeu a URL (ver lib/avatarPendente.js). Aqui,
        // com o perfil já na mão, a troca é concluída. Enfeite: nada
        // espera por isto, e falhar não mexe no perfil que já chegou.
        //
        // FORA do `if (perfil)`: conta que ainda não tem linha em
        // `perfis` também troca de foto (o `salvarPerfil` cria a linha,
        // como na troca normal), e a retomada dela não pode ficar de
        // fora — apontado na revisão do PR #314.
        const novo = await avatarService
          .retomarAvatarPendente(user.id, perfil, perfilService.salvarPerfil)
          .catch(() => null);
        if (vivo && novo) {
          setPerfil(novo);
          gravarCache("perfil", user.id, novo);
        }
      })
      .catch(() => {});

    // As molduras cedidas pelo painel. À parte do perfil e depois dele:
    // é enfeite, e nada do que a tela precisa para abrir espera por ela.
    // O `Promise.resolve().then` põe dentro da corrente até um serviço
    // que não exista (um dublê de teste sem esta função) — o login não
    // pode quebrar por causa de uma moldura.
    Promise.resolve()
      .then(() => perfilService.moldurasCedidas(user.id))
      .then((ids) => {
        if (vivo) setMoldurasCedidas(ids);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  return { user, carregandoSessao };
}
