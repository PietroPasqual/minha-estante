import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as backupService from "../../services/backupService";
import { resumo, tempoDesdeBackup } from "../../lib/backup";
import Modal from "../../components/Modal";
import { guardaDeConta } from "../../lib/conta";
import { IconBaixar, IconEnviar } from "../../components/Icons";

// ---------- Backup: exportar e importar a estante ----------
// Ilha independente dentro de Configurações: fala só com a estante e com
// o serviço de backup, e guarda a própria referência do input de arquivo.
// Escolher o arquivo mostra um resumo; só o "Importar N obras" grava.
export default function BackupCard() {
  const user = useStore((s) => s.user);
  const obras = useStore((s) => s.obras);
  const setObras = useStore((s) => s.setObras);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const arquivoRef = useRef(null);
  // O que não entrou fica na tela até a pessoa resolver: um toast some
  // em cinco segundos, e o relatório de 297 obras precisa continuar
  // alcançável depois disso.
  const [naoEntrou, setNaoEntrou] = useState(null);
  const [andamento, setAndamento] = useState(null);
  const [saindo, setSaindo] = useState(null);
  // O arquivo escolhido e o que ele traria, esperando o "Confirmar".
  const [aConfirmar, setAConfirmar] = useState(null); // { file, previa } | null
  const [ultimo, setUltimo] = useState(() => (user ? backupService.ultimoBackup(user.id) : null));

  const anotar = () => {
    if (!user) return;
    backupService.anotarBackup(user.id);
    setUltimo(backupService.ultimoBackup(user.id));
  };

  const exportar = () => {
    try {
      const n = backupService.exportarObras(obras);
      anotar();
      mostrarToast(`Exportadas ${n} obras.`);
    } catch (e) {
      mostrarToast(e.message);
    }
  };

  const exportarCsv = () => {
    try {
      const n = backupService.exportarObrasCsv(obras);
      mostrarToast(`Exportadas ${n} obras em planilha.`);
    } catch (e) {
      mostrarToast(e.message);
    }
  };

  // ---------- "todos os meus dados" é outra coisa ----------
  // A exportação da estante leva as obras, num formato que a importação
  // lê de volta. Esta leva tudo o que existe da conta no banco — perfil,
  // mensagens, amizades, denúncias, referências ao que foi enviado —, e
  // não volta pela importação. O arquivo diz isso por dentro, e o botão
  // diz por fora.
  const exportarTudo = async () => {
    setSaindo({ feitas: 0, total: 1, o_que: "" });
    try {
      const arquivo = await backupService.exportarTodosOsDados(user.id, setSaindo);
      const linhas = Object.values(arquivo.contagem).reduce((a, b) => a + b, 0);
      if (arquivo.completo) anotar();
      mostrarToast(
        arquivo.completo
          ? `Seus dados saíram: ${linhas} registros.`
          : `Saíram ${linhas} registros, mas ${arquivo.incompleto.length} parte(s) faltaram — veja "incompleto" no arquivo.`
      );
    } catch (e) {
      mostrarToast(e.message || "Não foi possível exportar seus dados.");
    } finally {
      setSaindo(null);
    }
  };

  // ---------- escolher o arquivo só LÊ ----------
  // Gravava direto: um toque no arquivo errado e cem obras entravam na
  // estante. Agora o arquivo é lido e resumido, e só o "Confirmar" grava
  // — ao contrário do ImportarModal, que já tinha prévia.
  const escolher = async (e) => {
    // zera o input antes de qualquer coisa: sem isso, escolher o MESMO
    // arquivo de novo não dispara evento e parece que nada aconteceu
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      setAConfirmar({ file, previa: await backupService.previaDoBackup(file, obras) });
    } catch (err) {
      mostrarToast(err.message || "Arquivo inválido ou corrompido.");
    }
  };

  const importar = async (file) => {
    setAConfirmar(null);
    const minha = guardaDeConta(useStore.getState);
    setNaoEntrou(null);
    setAndamento(null);
    try {
      // A estante de AGORA, e não a da prévia: entre ler e confirmar
      // outro aparelho pode ter mudado algo.
      const r = await backupService.importarObras(
        file,
        useStore.getState().obras,
        user.id,
        (progresso) => {
          if (minha()) setAndamento(progresso);
        },
        minha
      );
      if (!minha()) return;

      // `useStore.getState().obras` na hora de gravar, não a `obras` do
      // fecho: ler um arquivo grande e comparar contra a estante toda
      // leva um tempo, e outro aparelho pode mudar a estante nesse
      // meio-tempo (`useRealtimeObras`). Mesclar em cima do fecho VELHO
      // apagaria essa mudança concorrente.
      if (r.criadas.length) setObras([...r.criadas, ...useStore.getState().obras]);

      // ---------- a frase conta o que aconteceu ----------
      // Era: "Todas as obras do arquivo já estão na estante" sempre que
      // nada tivesse sido criado — inclusive quando as trezentas tinham
      // FALHADO. A pessoa ia embora achando que estava tudo certo.
      mostrarToast(
        resumo({
          criadas: r.criadas.length,
          duplicadas: r.duplicadas,
          invalidas: r.invalidas.length,
          falhas: r.falhas.length,
        })
      );

      if (r.invalidas.length || r.falhas.length) setNaoEntrou(r);
    } catch (err) {
      // A mensagem do serviço diz QUAL é o problema (versão futura,
      // arquivo grande, JSON quebrado). "Inválido ou corrompido" para
      // todos os casos não dava a ninguém o que fazer a respeito.
      if (minha()) mostrarToast(err.message || "Arquivo inválido ou corrompido.");
    } finally {
      if (minha()) setAndamento(null);
    }
  };

  const baixarRelatorio = () => {
    if (!backupService.baixarRelatorio(naoEntrou)) {
      mostrarToast("O navegador bloqueou o download.");
    }
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-backup">
        Backup <span className="label-hint">(salve ou restaure sua estante)</span>
      </span>
      <div className="backup-row" role="group" aria-labelledby="g-backup">
        <button type="button" className="btn-fetch" onClick={exportar}>
          <IconBaixar /> Exportar estante
        </button>
        <button type="button" className="btn-fetch" onClick={() => arquivoRef.current?.click()}>
          <IconEnviar /> Importar estante
        </button>
        <input
          ref={arquivoRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={escolher}
        />
      </div>
      {andamento && (
        <div className="fetch-hint" style={{ marginTop: 6 }} role="status">
          Importando {andamento.feitas} de {andamento.total}…
        </div>
      )}

      {naoEntrou && (
        <div className="backup-falhas" role="alert">
          <p>
            {naoEntrou.invalidas.length + naoEntrou.falhas.length} obra(s) não entraram. O relatório
            diz quais e por quê.
          </p>
          <button type="button" className="btn-fetch" onClick={baixarRelatorio}>
            <IconBaixar /> Baixar relatório
          </button>
        </div>
      )}

      <div className="fetch-hint" style={{ marginTop: 6 }}>
        Exporta suas obras num arquivo. Guarde como segurança ou leve para outra conta.{" "}
        <button type="button" className="link-btn" onClick={exportarCsv}>
          Baixar em planilha (.csv)
        </button>
      </div>
      {/* Uma linha que lembra: não há cópia automática do banco, e quem
          nunca exportou não sabe que deveria. */}
      <div className="fetch-hint backup-ultimo" style={{ marginTop: 6 }}>
        {ultimo
          ? `Último backup neste aparelho: ${tempoDesdeBackup(ultimo)}.`
          : "Você ainda não fez nenhum backup neste aparelho."}
      </div>

      <div className="backup-tudo">
        <button type="button" className="btn-fetch" onClick={exportarTudo} disabled={!!saindo}>
          <IconBaixar /> {saindo ? "Reunindo…" : "Exportar todos os meus dados"}
        </button>
        {saindo && saindo.o_que && (
          <span className="fetch-hint" role="status">
            {saindo.o_que.replace(/_/g, " ")}…
          </span>
        )}
        <div className="fetch-hint" style={{ marginTop: 6 }}>
          Tudo o que este app guarda de você: perfil, obras e anotações, leituras, coleções, amigos,
          mensagens, publicações, denúncias e a lista do que você enviou. É uma cópia para leitura —
          para restaurar a estante, use "Exportar estante".
        </div>
      </div>

      {aConfirmar && (
        <Modal
          onClose={() => setAConfirmar(null)}
          className="pequeno"
          rotulo="Confirmar importação"
        >
          <h2>Importar este arquivo?</h2>
          <p>
            O arquivo tem {aConfirmar.previa.total}{" "}
            {aConfirmar.previa.total === 1 ? "obra" : "obras"}:{" "}
            <strong>
              {aConfirmar.previa.novas} {aConfirmar.previa.novas === 1 ? "nova" : "novas"}
            </strong>
            {aConfirmar.previa.duplicadas > 0 && `, ${aConfirmar.previa.duplicadas} já na estante`}
            {aConfirmar.previa.invalidas > 0 && `, ${aConfirmar.previa.invalidas} com problema`}.
          </p>
          <p className="label-hint">
            Só as novas entram. Nada do que já está na estante é apagado ou trocado.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={() => setAConfirmar(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={aConfirmar.previa.novas === 0}
              onClick={() => importar(aConfirmar.file)}
            >
              {aConfirmar.previa.novas === 0
                ? "Nada a importar"
                : `Importar ${aConfirmar.previa.novas} ${
                    aConfirmar.previa.novas === 1 ? "obra" : "obras"
                  }`}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
