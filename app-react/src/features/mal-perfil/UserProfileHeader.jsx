import { IconBusca, IconSino, IconPerfil } from "../../components/Icons";

// ---------- Cabeçalho simplificado ----------
export default function UserProfileHeader() {
  return (
    <header className="mal-topbar">
      <h1 className="mal-logo display">Minha Estante</h1>
      <div className="mal-topbar-actions">
        <button className="mal-icon-btn" aria-label="Buscar"><IconBusca /></button>
        <button className="mal-icon-btn" aria-label="Notificações"><IconSino /></button>
        <button className="mal-icon-btn avatar" aria-label="Perfil"><IconPerfil /></button>
      </div>
    </header>
  );
}
