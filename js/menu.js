/* ==========================================================================
   menu.js — Menu de navegação responsivo
   Abre/fecha o menu hambúrguer no mobile.
   ========================================================================== */

document.addEventListener("DOMContentLoaded", function () {
  const botaoMenu = document.querySelector(".menu");
  const nav = document.getElementById("nav");

  if (!botaoMenu || !nav) return;

  function fecharMenu() {
    nav.classList.remove("active");
    botaoMenu.setAttribute("aria-expanded", "false");
  }

  function alternarMenu() {
    const aberto = nav.classList.toggle("active");
    botaoMenu.setAttribute("aria-expanded", aberto ? "true" : "false");
  }

  botaoMenu.addEventListener("click", alternarMenu);

  // Fecha o menu ao escolher um item
  nav.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", fecharMenu);
  });

  // Fecha o menu quando a tela volta para o modo desktop
  window.addEventListener("resize", function () {
    if (window.innerWidth > 800) fecharMenu();
  });
});
