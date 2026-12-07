/* ==========================================================================
   contact-form.js — Formulário de contato via WhatsApp
   Monta a mensagem com os dados do formulário e abre a conversa.
   ========================================================================== */

document.addEventListener("DOMContentLoaded", function () {
  const form = document.getElementById("contactForm");

  if (!form) return;

  // Número usado caso o botão flutuante não esteja na página.
  const NUMERO_PADRAO = "5500000000000";

  // O número é definido UMA única vez no botão flutuante de WhatsApp
  // (âncora .whatsapp no final do index.html) — evita duplicar cadastro.
  function obterNumeroWhatsApp() {
    const botao = document.querySelector(".whatsapp");
    if (!botao) return NUMERO_PADRAO;

    const encontrado = botao.href.match(/wa\.me\/(\d+)/);
    return encontrado ? encontrado[1] : NUMERO_PADRAO;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    const nome = document.getElementById("nome").value;
    const email = document.getElementById("email").value;
    const tipo = document.getElementById("tipo").value;
    const mensagem = document.getElementById("mensagem").value;

    const texto =
      "Olá! Gostaria de informações sobre atendimento psicológico.\n\n" +
      "Nome: " + nome + "\n" +
      "E-mail: " + email + "\n" +
      "Atendimento: " + tipo + "\n" +
      "Mensagem: " + mensagem;

    const url = "https://wa.me/" + obterNumeroWhatsApp() +
      "?text=" + encodeURIComponent(texto);

    window.open(url, "_blank", "noopener,noreferrer");
  });
});
