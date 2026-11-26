import { useEffect, useState } from "react";

import { config } from "@/dados/config";
import { obterCliente } from "@/dados/supabase";

export function useUserId(): string | null {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!config.ok) return undefined;
    const cliente = obterCliente();
    let vivo = true;

    void cliente.auth.getSession().then(({ data }) => {
      if (vivo) setUserId(data.session?.user.id ?? null);
    });

    const { data } = cliente.auth.onAuthStateChange((_evento, sessao) => {
      if (vivo) setUserId(sessao?.user.id ?? null);
    });

    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return userId;
}
