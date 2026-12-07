/* ==========================================================================
   config.js — Chaves de conexão e ajustes gerais do sistema
   --------------------------------------------------------------------------
   COMO PREENCHER:
   1. Acesse app.supabase.com → seu projeto → Settings → API
   2. Copie "Project URL" e "anon public" e cole nos campos abaixo.
   Enquanto os valores estiverem como COLE_AQUI, o site roda em modo
   demonstração (sem salvar dados) — nada quebra, só não persiste.
   ========================================================================== */

window.APP_CONFIG = {

  SUPABASE_URL: "COLE_AQUI_SUA_URL",
  SUPABASE_ANON_KEY: "COLE_AQUI_SUA_CHAVE_ANON",

  /* Dias oferecidos na página pública de agendamento */
  DIAS_PUBLICOS: 14,

  /* Duração padrão de cada atendimento (minutos) */
  DURACAO_PADRAO: 60,

  /* WhatsApp com DDI: 55 + DDD + número (só dígitos) */
  WHATSAPP: "5500000000000"
};
