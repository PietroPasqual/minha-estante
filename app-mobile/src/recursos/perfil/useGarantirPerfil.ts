import { useEffect } from "react";

import { garantirPerfil } from "@/recursos/perfil/conta";
import { clienteDaConta, metadadosDoLogin } from "@/recursos/perfil/contexto";
import { registrar } from "@/seguranca/logger";

// Uma vez por conta que entra: se o perfil não existe no servidor, ele nasce
// aqui, com o nome e o @nick do cadastro. Sem isto, quem se cadastra só pelo
// celular ficava com uma conta sem perfil até abrir o site.
export function useGarantirPerfil(userId: string | null): void {
  useEffect(() => {
    if (!userId) return;
    let viva = true;
    void (async () => {
      const r = await garantirPerfil(clienteDaConta(), userId, await metadadosDoLogin());
      if (viva && r === "criado") registrar.aviso("perfil criado na primeira sessão", null);
    })();
    return () => {
      viva = false;
    };
  }, [userId]);
}
