/* ==========================================================================
   configuracoes.js — Perfil profissional, horários de atendimento e senha
   ========================================================================== */

window.ConfigUI = (function () {
  const el = App.el, limpar = App.limpar;
  let raiz = null;

  /* =============================== PERFIL =============================== */
  async function secaoPerfil() {
    const perfil = await Auth.carregarPerfil();

    const inpNome = el("input", { type: "text", id: "c-nome", value: perfil.nome || "",
      placeholder: "Seu nome completo" });
    const inpCrp = el("input", { type: "text", id: "c-crp", value: perfil.crp || "",
      placeholder: "Ex.: 00/000000" });
    const inpTel = el("input", { type: "tel", id: "c-tel", value: perfil.telefone || "",
      placeholder: "(00) 00000-0000" });

    const btnSalvar = el("button", { class: "btn-primario", type: "button", text: "Salvar perfil",
      onclick: async function () {
        if (!inpNome.value.trim()) { App.toast("O nome é obrigatório.", "erro"); return; }
        btnSalvar.disabled = true;
        try {
          await Auth.salvarPerfil({
            nome: inpNome.value.trim(),
            crp: inpCrp.value.trim() || null,
            telefone: inpTel.value.trim() || null
          });
          App.toast("Perfil atualizado.");
        } catch (e) { App.toast(App.msgErro(e), "erro"); }
        finally { btnSalvar.disabled = false; }
      } });

    return el("section", { class: "painel-secao" },
      el("h2", { text: "Meu perfil" }),
      el("p", { class: "dica", text: "Aparece para você no painel. O público só vê nome e CRP." }),
      el("div", { class: "form-grid" },
        el("div", { class: "campo" }, el("label", { for: "c-nome", text: "Nome *" }), inpNome),
        el("div", { class: "campo" }, el("label", { for: "c-crp", text: "CRP" }), inpCrp),
        el("div", { class: "campo" }, el("label", { for: "c-tel", text: "Telefone" }), inpTel)
      ),
      el("div", { class: "acoes-secao" }, btnSalvar)
    );
  }

  /* ============================== HORÁRIOS ============================== */
  async function secaoHorarios() {
    const user = await Auth.usuario();
    const { data, error } = await App.sb.from("disponibilidade")
      .select("dia_semana, inicio, fim, intervalo_min, ativo")
      .order("dia_semana");
    if (error) throw error;

    const existentes = {};
    (data || []).forEach(function (r) { existentes[Number(r.dia_semana)] = r; });

    const corpo = el("div", { class: "tabela-horarios" });
    const campos = [];

    App.DIAS_LONGO.forEach(function (dia, i) {
      const reg = existentes[i] || {};
      const chk = el("input", { type: "checkbox", id: "disp-ativo-" + i });
      chk.checked = reg.ativo !== undefined ? !!reg.ativo : (i >= 1 && i <= 5);
      const ini = el("input", { type: "time", id: "disp-ini-" + i, value: reg.inicio || "09:00" });
      const fim = el("input", { type: "time", id: "disp-fim-" + i, value: reg.fim || "18:00" });
      const int = el("select", { id: "disp-int-" + i },
        el("option", { value: "30", text: "30 min" }),
        el("option", { value: "45", text: "45 min" }),
        el("option", { value: "60", text: "60 min" }),
        el("option", { value: "90", text: "90 min" }));
      int.value = String(reg.intervalo_min || 60);

      campos.push({ i: i, chk: chk, ini: ini, fim: fim, int: int });

      const linha = el("div", { class: "linha-horario" },
        el("label", { class: "dia-horario", for: "disp-ativo-" + i },
          chk, el("span", { text: dia.charAt(0).toUpperCase() + dia.slice(1) })),
        el("div", { class: "horas" }, ini, el("span", { text: "às" }), fim),
        int
      );
      linha.classList.toggle("desligado", !chk.checked);
      chk.addEventListener("change", function () { linha.classList.toggle("desligado", !chk.checked); });
      corpo.appendChild(linha);
    });

    function preencherPadrao() {
      campos.forEach(function (c) {
        const util = c.i >= 1 && c.i <= 5;
        c.chk.checked = util;
        c.ini.value = "09:00";
        c.fim.value = "18:00";
        c.int.value = "60";
        c.chk.dispatchEvent(new Event("change"));
      });
      App.toast("Horário padrão aplicado — clique em Salvar para confirmar.");
    }

    async function salvar() {
      const linhas = [];
      for (let k = 0; k < campos.length; k++) {
        const c = campos[k];
        if (c.chk.checked) {
          if (!c.ini.value || !c.fim.value || c.ini.value >= c.fim.value) {
            App.toast("Horário inválido em " + App.DIAS_LONGO[c.i] + ".", "erro");
            return;
          }
        }
        linhas.push({
          profissional_id: user.id,
          dia_semana: c.i,
          inicio: c.ini.value || "09:00",
          fim: c.fim.value || "18:00",
          intervalo_min: Number(c.int.value) || 60,
          ativo: c.chk.checked
        });
      }
      const { error } = await App.sb.from("disponibilidade")
        .upsert(linhas, { onConflict: "profissional_id,dia_semana" });
      if (error) { App.toast(App.msgErro(error), "erro"); return; }
      App.toast("Horários salvos. A agenda pública já usa esses horários.");
    }

    const btnSalvar = el("button", { class: "btn-primario", type: "button",
      text: "Salvar horários", onclick: salvar });

    return el("section", { class: "painel-secao" },
      el("h2", { text: "Horários de atendimento" }),
      el("p", { class: "dica", text: "Define os horários oferecidos na página pública de agendamento. " +
        "Os já ocupados aparecem automaticamente como indisponíveis." }),
      corpo,
      el("div", { class: "acoes-secao" },
        el("button", { class: "btn-secundario", type: "button", text: "Padrão seg–sex 09h–18h",
          onclick: preencherPadrao }),
        btnSalvar)
    );
  }

  /* =============================== SENHA =============================== */
  function secaoSenha() {
    const inp = el("input", { type: "password", id: "c-senha",
      placeholder: "Nova senha (mínimo 6 caracteres)", autocomplete: "new-password" });
    const btn = el("button", { class: "btn-primario", type: "button", text: "Alterar senha",
      onclick: async function () {
        if (inp.value.length < 6) { App.toast("A senha precisa de ao menos 6 caracteres.", "erro"); return; }
        btn.disabled = true;
        try {
          await Auth.trocarSenha(inp.value);
          inp.value = "";
          App.toast("Senha alterada com sucesso.");
        } catch (e) { App.toast(App.msgErro(e), "erro"); }
        finally { btn.disabled = false; }
      } });

    return el("section", { class: "painel-secao" },
      el("h2", { text: "Segurança" }),
      el("div", { class: "form-grid" },
        el("div", { class: "campo largo" },
          el("label", { for: "c-senha", text: "Nova senha" }), inp)),
      el("div", { class: "acoes-secao" }, btn)
    );
  }

  /* =============================== INÍCIO ============================== */
  async function init(container) {
    raiz = container;
    limpar(raiz);
    raiz.appendChild(el("div", { class: "carregando", text: "Carregando configurações…" }));

    try {
      const [p, h] = await Promise.all([secaoPerfil(), secaoHorarios()]);
      limpar(raiz);
      raiz.appendChild(p);
      raiz.appendChild(h);
      raiz.appendChild(secaoSenha());
    } catch (e) {
      limpar(raiz);
      raiz.appendChild(el("div", { class: "erro-painel", text: App.msgErro(e) }));
    }
  }

  function parar() { raiz = null; }

  return { init: init, parar: parar };
})();
