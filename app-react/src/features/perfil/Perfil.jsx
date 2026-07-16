// ---------- Feature: Perfil (a migrar) ----------
// Nome, @nick, troca de senha, estante pública.
// No app atual: função abrirPerfil() e o modal #profile-overlay.
//
// Ponto de atenção na migração: o salvamento do perfil precisa
// LER o perfil existente e MESCLAR antes de gravar (upsert), senão
// apaga campos. Esse foi um bug real no app antigo — manter o cuidado:
//
//   const atual = await buscarPerfil(user.id);
//   await sb.from("perfis").upsert({ ...atual, nick: novoNick });

export default function Perfil() {
  return (
    <div className="perfil-placeholder">
      <p>Perfil, @nick, senha, estante pública — a migrar.</p>
    </div>
  );
}
