/*
 * CONFIGURAÇÃO DA AGENDA
 * Edite este arquivo para ajustar os horários e o contato.
 * whatsapp: somente números, com código do país e DDD. Ex.: 5544999999999
 * workingDays: 0=domingo, 1=segunda, ... 6=sábado
 * slots: horários no formato 24h.
 */
window.AGENDA_CONFIG = {
  professionalName: "Psicologia & Cuidado",
  whatsapp: "5544000000000", // SUBSTITUA pelo WhatsApp profissional
  minAdvanceDays: 1,
  maxAdvanceDays: 60,
  blockedDates: [], // Ex.: ["2026-12-25", "2027-01-01"]
  workingDays: [1, 2, 3, 4, 5], // Segunda a sexta
  slots: ["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00", "17:00"],
  unavailableSlots: {
    // Exemplo: "2026-12-10": ["09:00", "14:00"]
  },
  businessTimezone: "America/Sao_Paulo"
};
