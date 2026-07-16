// ---------- Feature: Social (a migrar) ----------
// Amigos, grupos e trilha. No app atual isso está nas funções
// renderAmigos(), renderGrupos(), renderTrilha().
//
// PRÓXIMO PASSO da migração: trazer essas telas pra cá, uma de cada vez.
// Cada uma vira um componente (Amigos.jsx, Grupos.jsx, Trilha.jsx).

export default function Social() {
  return (
    <div className="social-placeholder">
      <p>Amigos · Grupos · Trilha</p>
      <small>Feature a ser migrada do app atual.</small>
    </div>
  );
}
