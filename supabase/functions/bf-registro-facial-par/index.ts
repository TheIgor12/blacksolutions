// Pareamento por QR Code. Segredos ficam em variáveis Supabase.
// Não registra corpo, código, bilhete ou foto.
import { handler } from './handler.mjs';
Deno.serve(handler({
 base:Deno.env.get('SUPABASE_URL'),
 anon:Deno.env.get('SUPABASE_ANON_KEY'),
 secret:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
 origin:Deno.env.get('BF_REGISTRO_FACIAL_ORIGEM')||'https://blackflow.app.br'
}));
