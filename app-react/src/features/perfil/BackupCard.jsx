import { useRef } from "react";
import { useStore } from "../../store/useStore";
import * as backupService from "../../services/backupService";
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

  const exportar = () => {
    try {
      const n = backupService.exportarObras(obras);
      mostrarToast(`Exportadas ${n} obras.`);
    } catch (e) {
      mostrarToast(e.message);
    }
  };

  const importar = async (e) => {
    // zera o input antes de qualquer coisa: sem isso, escolher o MESMO
    // arquivo de novo não dispara evento e parece que nada aconteceu
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const criadas = await backupService.importarObras(file, obras, user.id);
      if (!criadas.length) {
        mostrarToast("Todas as obras do arquivo já estão na estante.");
        return;
      }
      // `useStore.getState().obras` na hora de gravar, não a `obras` do
      // fecho: ler um arquivo grande e comparar contra a estante toda
      // leva um tempo, e outro aparelho pode mudar a estante nesse
      // meio-tempo (`useRealtimeObras`). Mesclar em cima do fecho VELHO
      // apagaria essa mudança concorrente.
      setObras([...criadas, ...useStore.getState().obras]);
      mostrarToast(`Importadas ${criadas.length} obras novas.`);
    } catch (err) {
      mostrarToast("Arquivo inválido ou corrompido.");
    }
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-backup">
        Backup <span className="label-hint">(salve ou restaure sua estante)</span>
      </span>
      <div className="backup-row" role="group" aria-labelledby="g-backup">
        <button type="button" className="btn-fetch" onClick={exportar}>
          <IconBaixar /> Exportar dados
        </button>
        <button type="button" className="btn-fetch" onClick={() => arquivoRef.current?.click()}>
          <IconEnviar /> Importar dados
        </button>
        <input
          ref={arquivoRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={importar}
        />
      </div>
      <div className="fetch-hint" style={{ marginTop: 6 }}>
        Exporta suas obras num arquivo. Guarde como segurança ou leve para outra conta.
      </div>
    </div>
  );
}
