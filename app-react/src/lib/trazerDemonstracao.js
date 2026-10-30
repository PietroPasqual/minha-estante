import { prepararImportacao } from "./importar";
import { importarObras } from "../services/importService";
import { entradaDaDemonstracao } from "./demonstracaoGuardada";

// O lado que grava, carregado só quando há o que trazer: a importação
// (e o serviço de catálogo que ela usa para completar capa e total) não
// entra no pacote de quem nunca passou pela demonstração.
export async function trazerObrasDaDemonstracao(obrasGuardadas, store) {
  const { user, obras, setObras, mostrarToast } = store.getState();
  if (!user) return;
  const { novas } = prepararImportacao(obrasGuardadas.map(entradaDaDemonstracao), obras);
  if (!novas.length) {
    mostrarToast("Essas obras já estavam na sua estante.");
    return;
  }
  const { criadas } = await importarObras(novas, user.id);
  if (criadas.length) setObras([...criadas, ...store.getState().obras]);
  mostrarToast(
    criadas.length === 1
      ? "A obra da demonstração está na sua estante."
      : `${criadas.length} obras da demonstração estão na sua estante.`
  );
}
