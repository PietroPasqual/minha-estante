import { useEffect, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as perfilService from "../../services/perfilService";
import * as avatarService from "../../services/avatarService";
import AvatarCropModal from "./AvatarCropModal";
import { anotarAvatarPendente, esquecerAvatarPendente } from "../../lib/avatarPendente";
import { reduzirParaCorte } from "../../lib/reduzirImagem";

// ---------- trocar a foto de perfil, por duas portas ----------
// Era do HeroCard sozinho: o avatar do Perfil era o botão, com um lápis
// por cima. O dono pediu duas portas — no Perfil, a própria foto, sem o
// lápis (ele ficava por cima da moldura); em Configurações → Sua conta,
// a foto SEM moldura e COM o lápis, junto do resto do que a pessoa é
// para o app (nome, @nick, bio).
//
// O caminho é um só — escolher o arquivo, cortar, enviar, gravar no
// perfil, faxinar as antigas — e mora aqui, para as duas portas não
// divergirem na ordem, que é a parte delicada (ver `salvarAvatarCortado`).
//
// Devolve o campo de arquivo e o modal de corte SEPARADOS: quem usa
// decide onde cada um entra. O modal não pode nascer dentro de um cartão
// com `transform`, que viraria a referência do `position: fixed` dele.

/**
 * @returns {{
 *   enviando: boolean,
 *   abrir: () => void,
 *   remover: () => Promise<void>,
 *   campo: import("react").ReactElement,
 *   corte: import("react").ReactElement | null,
 * }}
 */
export function useTrocarFoto() {
  const { user, setPerfil, mostrarToast } = useCampos("user", "setPerfil", "mostrarToast");
  const arquivoRef = useRef(null);
  const [enviando, setEnviando] = useState(false);
  const [fotoParaCortar, setFotoParaCortar] = useState(null);

  const escolherArquivo = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      mostrarToast("Escolha um arquivo de imagem.");
      return;
    }
    // A foto da câmera entra no corte já reduzida — ver lib/reduzirImagem.js.
    setFotoParaCortar(URL.createObjectURL(await reduzirParaCorte(file)));
  };

  const fecharCorte = () => setFotoParaCortar(null);

  // ---------- um dono só para o object URL ----------
  // Ele era revogado no `fecharCorte`, e só ali: sair do Perfil com o
  // modal aberto deixava o blob preso na memória até a aba fechar. Aqui
  // a limpeza acompanha o valor — troca ou desmonte, revoga.
  useEffect(() => {
    if (!fotoParaCortar) return;
    return () => URL.revokeObjectURL(fotoParaCortar);
  }, [fotoParaCortar]);

  const salvarAvatarCortado = async (arquivoCortado) => {
    fecharCorte();
    if (!user) return;
    setEnviando(true);
    try {
      // ---------- a ordem importa, e ela é esta ----------
      // Enviar, gravar no perfil, CONFIRMAR, e só então apagar as
      // anteriores. Antes a faxina vinha no meio do envio: se a gravação
      // do perfil falhasse, a foto anterior já tinha sido apagada e o
      // perfil ficava apontando para um arquivo que não existe mais.
      //
      // ---------- e a anotação que atravessa uma queda da página ----------
      // Escrita antes do envio, apagada quando o perfil responde. Se o
      // Android derrubar a aba entre os dois passos (aconteceu), a
      // próxima abertura termina a troca — ver lib/avatarPendente.js.
      const { url, caminho } = await avatarService.enviarAvatar(arquivoCortado, user.id, {
        antesDeEnviar: (p) => anotarAvatarPendente({ userId: user.id, ...p }),
      });
      try {
        setPerfil(await perfilService.salvarPerfil(user.id, { avatar_url: url }));
        esquecerAvatarPendente();
      } catch (err) {
        // O perfil não aceitou: some com o arquivo que acabou de subir e
        // deixa a foto anterior no ar, funcionando como estava.
        esquecerAvatarPendente();
        await avatarService.descartarAvatar(caminho);
        throw err;
      }
      // Daqui para baixo a foto nova já é a do perfil. A faxina é
      // oportunista e não pode derrubar uma troca que deu certo.
      avatarService.limparAvatarsAntigos(user.id, caminho);
      mostrarToast("Foto de perfil atualizada!");
    } catch (err) {
      // O envio falhou e a pessoa está vendo o erro: não há troca pela
      // metade para a próxima abertura terminar.
      esquecerAvatarPendente();
      mostrarToast(err.message || "Não foi possível trocar a foto.");
    } finally {
      setEnviando(false);
    }
  };

  // ---------- tirar a foto, e voltar à inicial ----------
  // O perfil primeiro, a faxina depois — a mesma ordem da troca: se a
  // gravação falhar, a foto continua no ar e no armazenamento. Sem
  // caminho a manter, `limparAvatarsAntigos` leva todas.
  const remover = async () => {
    if (!user) return;
    setEnviando(true);
    try {
      setPerfil(await perfilService.salvarPerfil(user.id, { avatar_url: null }));
      avatarService.limparAvatarsAntigos(user.id, null);
      mostrarToast("Foto removida.");
    } catch (err) {
      mostrarToast(err.message || "Não foi possível remover a foto.");
    } finally {
      setEnviando(false);
    }
  };

  return {
    enviando,
    remover,
    abrir: () => arquivoRef.current?.click(),
    campo: (
      <input
        ref={arquivoRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={escolherArquivo}
      />
    ),
    corte: fotoParaCortar ? (
      <AvatarCropModal src={fotoParaCortar} onCancel={fecharCorte} onSave={salvarAvatarCortado} />
    ) : null,
  };
}
