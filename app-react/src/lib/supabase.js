import { createClient } from "@supabase/supabase-js";

// Credenciais do Supabase (as mesmas do app atual).
// Dica: no futuro dá pra mover isso pra um arquivo .env
// (VITE_SUPABASE_URL etc.) pra não deixar exposto no código.
const SUPABASE_URL = "https://tyeaxmbsndzmjxnreklm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Co0KgsWJKzBLiYH99FxHDQ_SMqEwyfb";

// Um único cliente compartilhado por todo o app.
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
