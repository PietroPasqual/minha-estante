import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import * as backupService from "../../services/backupService";
import { resumo } from "../../lib/backup";
import { guardaDeConta } from "../../lib/conta";
import { IconBaixar, IconEnviar } from "../../components/Icons";

// ---------- Backup: exportar e importar a estante ----------
// Ilha independente dentro de Configurações: fala só com a estante e com
// o serviço de backup, e guarda a própria referência do input de arquivo.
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

  const exportar = () => {
    try {
      const n = backupService.exportarObras(obras);
      mostrarToast(`Exportadas ${n} obras.`);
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

  const importar = async (e) => {
    // zera o input antes de qualquer coisa: sem isso, escolher o MESMO
    // arquivo de novo não dispara evento e parece que nada aconteceu
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const minha = guardaDeConta(useStore.getState);
    setNaoEntrou(null);
    setAndamento(null);
    try {
      const r = await backupService.importarObras(
        file,
        obras,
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
          onChange={importar}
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
        Exporta suas obras num arquivo. Guarde como segurança ou leve para outra conta.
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
    </div>
  );
}
