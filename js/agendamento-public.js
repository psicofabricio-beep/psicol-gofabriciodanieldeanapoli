/* ==========================================================================
   agendamento-public.js — Página pública: escolher profissional, dia e horário
   Os horários já ocupados somem na hora (Supabase Realtime + constraint
   única no banco), então duas pessoas nunca reservam a mesma vaga.
   ========================================================================== */

window.AgendamentoPublico = (function () {
  const el = App.el, limpar = App.limpar;

  let raiz = null;
  let profissionais = [];
  let profSel = null;
  let regras = [];
  let ocupados = [];
  let diaSel = null;
  let horaSel = null;
  let canal = null;
  let atualizando = false;

  /* =============================== DADOS ================================ */
  async function carregarTudo() {
    const [profs, disp, slots] = await Promise.all([
      App.sb.from("profissionais_publicos").select("id, nome, crp").order("nome"),
      App.sb.from("disponibilidade").select("dia_semana, inicio, fim, intervalo_min, ativo"),
      App.sb.from("slots_publicos").select("profissional_id, data_hora, duracao_min, status")
    ]);
    if (profs.error) throw profs.error;
    if (disp.error) throw disp.error;
    if (slots.error) throw slots.error;

    profissionais = profs.data || [];
    regras = disp.data || [];
    ocupados = slots.data || [];
  }

  function regraDoDia(dia) {
    for (let i = 0; i < regras.length; i++) {
      if (Number(regras[i].dia_semana) === dia.getDay()) return regras[i];
    }
    return null;
  }

  function slotsDoDia(dia) {
    if (!profSel) return [];
    const doDia = ocupados.filter(function (o) {
      return o.profissional_id === profSel.id &&
        App.chaveDia(new Date(o.data_hora)) === App.chaveDia(dia);
    });
    return App.gerarSlots(regraDoDia(dia), doDia, dia, new Date(), App.config.DURACAO_PADRAO);
  }

  /* =============================== RENDER =============================== */
  function desenhar() {
    if (!raiz) return;
    limpar(raiz);

    if (!profissionais.length) {
      raiz.appendChild(el("div", { class: "vazio" },
        el("strong", { text: "Nenhum profissional publicado ainda." }),
        el("span", { text: "Assim que o cadastro for concluído, os horários aparecem aqui." })));
      return;
    }

    /* Profissional */
    if (profissionais.length > 1) {
      const sel = el("select", { class: "sel-profissional",
        onchange: function () {
          profSel = profissionais.filter(function (p) { return p.id === sel.value; })[0] || null;
          horaSel = null;
          desenhar();
        } });
      profissionais.forEach(function (p) {
        sel.appendChild(el("option", { value: p.id,
          text: p.nome + (p.crp ? " · CRP " + p.crp : "") }));
      });
      if (profSel) sel.value = profSel.id;
      raiz.appendChild(el("div", { class: "campo-selecao" },
        el("label", { text: "Profissional" }), sel));
    } else if (!profSel) {
      profSel = profissionais[0];
    }

    /* Dias */
    const hoje = App.hoje();
    const totalDias = Number(App.config.DIAS_PUBLICOS) || 14;
    const diasBox = el("div", { class: "dias-ag", role: "listbox", "aria-label": "Escolha o dia" });
    let achouDia = false;

    for (let i = 0; i < totalDias; i++) {
      const d = App.somaDias(hoje, i);
      const livres = slotsDoDia(d);
      const estaSelecionado = diaSel && App.chaveDia(diaSel) === App.chaveDia(d);
      if (livres.length && !achouDia) { achouDia = true; if (!diaSel) diaSel = d; }

      const btn = el("button", { type: "button",
        class: "dia-chip" + (estaSelecionado ? " ativo" : "") + (livres.length ? "" : " sem-vagas"),
        disabled: livres.length ? null : "disabled",
        "aria-label": App.rotuloDia(d) + (livres.length ? ", " + livres.length + " horários" : ", sem horários"),
        onclick: (function (dd) { return function () { diaSel = dd; horaSel = null; desenhar(); }; })(d) },
        el("span", { class: "dia-semana", text: App.DIAS_CURTO[d.getDay()] }),
        el("strong", { class: "dia-num", text: String(d.getDate()) }),
        el("span", { class: "dia-mes", text: App.MESES[d.getMonth()].slice(0, 3) }),
        el("span", { class: "dia-vagas",
          text: livres.length ? livres.length + (livres.length > 1 ? " vagas" : " vaga") : "lotado" })
      );
      diasBox.appendChild(btn);
    }
    raiz.appendChild(el("div", { class: "bloco" },
      el("h2", { class: "titulo-bloco", text: "1. Escolha o dia" }), diasBox));

    /* Horários */
    const horariosBox = el("div", { class: "horarios-ag" });
    if (diaSel) {
      const livres = slotsDoDia(diaSel);
      if (!livres.length) {
        horariosBox.appendChild(el("p", { class: "vazio-inline",
          text: "Nenhum horário livre neste dia — escolha outro." }));
      }
      livres.forEach(function (s) {
        const marcado = horaSel && horaSel.getTime() === s.getTime();
        horariosBox.appendChild(el("button", { type: "button",
          class: "hora-chip" + (marcado ? " ativo" : ""),
          onclick: function () { horaSel = s; desenhar(); } },
          el("span", { text: App.fmtHora(s.toISOString()) })));
      });
    } else {
      horariosBox.appendChild(el("p", { class: "vazio-inline", text: "Selecione um dia acima." }));
    }
    raiz.appendChild(el("div", { class: "bloco" },
      el("h2", { class: "titulo-bloco", text: "2. Escolha o horário" }), horariosBox));

    /* Formulário */
    raiz.appendChild(formulario());
  }

  function formulario() {
    const inpNome = el("input", { type: "text", id: "f-nome", required: "required",
      placeholder: "Seu nome completo", autocomplete: "name" });
    const inpContato = el("input", { type: "text", id: "f-contato", required: "required",
      placeholder: "WhatsApp ou e-mail para confirmação", autocomplete: "tel" });
    const selTipo = el("select", { id: "f-tipo" },
      el("option", { value: "presencial", text: "Atendimento presencial" }),
      el("option", { value: "online", text: "Atendimento online" }));
    const inpNotas = el("textarea", { id: "f-notas", rows: "2",
      placeholder: "O que você gostaria de compartilhar? (opcional)" });

    const btn = el("button", { class: "btn-primario grande", type: "submit",
      text: horaSel ? "Solicitar " + App.fmtHora(horaSel.toISOString()) + " de " +
        (diaSel ? App.rotuloDia(diaSel) : "") : "Escolha um horário primeiro",
      disabled: horaSel ? null : "disabled" });

    const form = el("form", { class: "form-agendamento",
      onsubmit: function (e) { e.preventDefault(); enviar(); } },
      el("h2", { class: "titulo-bloco", text: "3. Seus dados" }),
      inpNome, inpContato,
      el("div", { class: "linha-campos" },
        el("div", { class: "campo" }, el("label", { for: "f-tipo", text: "Tipo de atendimento" }), selTipo),
        el("div", { class: "campo" }, el("label", { text: "Horário escolhido" },
          el("input", { type: "text", readonly: "readonly",
            value: diaSel && horaSel
              ? App.fmtData(diaSel.toISOString()) + " às " + App.fmtHora(horaSel.toISOString())
              : "—" })))
      ),
      el("label", { for: "f-notas", text: "Mensagem (opcional)" }), inpNotas,
      btn,
      el("p", { class: "aviso-privacidade",
        text: "Seus dados são usados apenas para este atendimento e não são compartilhados." })
    );

    async function enviar() {
      if (!horaSel || !diaSel) { App.toast("Escolha dia e horário.", "erro"); return; }

      const nome = inpNome.value.trim();
      const contato = inpContato.value.trim();
      if (nome.length < 2) { App.toast("Digite seu nome.", "erro"); inpNome.focus(); return; }

      const ehEmail = App.validarEmail(contato);
      const digitos = App.soDigitos(contato);
      if (!ehEmail && digitos.length < 10) {
        App.toast("Informe um WhatsApp (com DDD) ou e-mail válido.", "erro");
        inpContato.focus();
        return;
      }

      btn.disabled = true;
      btn.textContent = "Enviando…";

      try {
        const { error } = await App.sb.from("agendamentos").insert({
          profissional_id: profSel.id,
          data_hora: horaSel.toISOString(),
          duracao_min: Number(App.config.DURACAO_PADRAO) || 60,
          tipo: selTipo.value,
          status: "solicitado",
          origem: "site",
          paciente_nome: nome,
          paciente_contato: contato,
          notas: inpNotas.value.trim() || null
        });
        if (error) throw error;
        telaSucesso(nome, contato);
      } catch (err) {
        App.toast(App.msgErro(err), "erro");
        /* A vaga pode ter sido levada por outra pessoa — atualiza a lista */
        try {
          const slots = await App.sb.from("slots_publicos")
            .select("profissional_id, data_hora, duracao_min, status");
          if (!slots.error) ocupados = slots.data || [];
          horaSel = null;
          desenhar();
        } catch (e2) { /* silencioso */ }
      } finally {
        btn.disabled = !horaSel;
        if (horaSel) {
          btn.textContent = "Solicitar " + App.fmtHora(horaSel.toISOString()) + " de " +
            (diaSel ? App.rotuloDia(diaSel) : "");
        } else btn.textContent = "Escolha um horário primeiro";
      }
    }

    return form;
  }

  function telaSucesso(nome, contato) {
    limpar(raiz);
    raiz.appendChild(el("div", { class: "tela-sucesso" },
      el("div", { class: "icone-sucesso", text: "✓" }),
      el("h2", { text: "Solicitação enviada!" }),
      el("p", { class: "resumo-sucesso" },
        el("strong", { text: App.fmtData(horaSel.toISOString()) }),
        el("span", { text: " às " + App.fmtHora(horaSel.toISOString()) }),
        el("span", { text: " com " + profSel.nome })),
      el("p", { text: "Você receberá a confirmação em: " + contato }),
      el("div", { class: "acoes-sucesso" },
        el("button", { class: "btn-secundario", type: "button", text: "Escolher outro horário",
          onclick: function () { horaSel = null; desenhar(); } }),
        el("a", { class: "btn-primario", target: "_blank", rel: "noopener noreferrer",
          href: "https://wa.me/" + App.config.WHATSAPP +
            "?text=" + encodeURIComponent("Olá! Acabei de solicitar um horário de terapia."),
          text: "Falar agora pelo WhatsApp" }))
    ));
  }

  /* ============================== REALTIME ============================== */
  function assinar() {
    if (canal) { try { App.sb.removeChannel(canal); } catch (e) {} canal = null; }
    canal = App.sb.channel("agendamento-publico")
      .on("postgres_changes", { event: "*", schema: "public", table: "agendamentos" },
        function () {
          if (atualizando) return;
          atualizando = true;
          setTimeout(async function () {
            atualizando = false;
            try {
              const slots = await App.sb.from("slots_publicos")
                .select("profissional_id, data_hora, duracao_min, status");
              if (slots.error) return;
              ocupados = slots.data || [];
              if (horaSel && slotsDoDia(diaSel).every(function (s) {
                return s.getTime() !== horaSel.getTime();
              })) {
                horaSel = null;
                App.toast("Alguém pegou esse horário — escolha outro.", "erro");
              }
              desenhar();
            } catch (e) { /* silencioso */ }
          }, 600);
        })
      .subscribe();
  }

  /* =============================== INÍCIO =============================== */
  async function init() {
    raiz = document.getElementById("conteudo-agendamento");
    if (!raiz) return;

    if (!App.configurado) {
      limpar(raiz);
      App.semConexao(function (n) { raiz.appendChild(n); });
      return;
    }

    limpar(raiz);
    raiz.appendChild(el("div", { class: "carregando", text: "Carregando horários…" }));

    try {
      await carregarTudo();
      desenhar();
      assinar();
    } catch (e) {
      limpar(raiz);
      raiz.appendChild(el("div", { class: "erro-painel", text: App.msgErro(e) }));
    }
  }

  document.addEventListener("DOMContentLoaded", init);

  return { init: init };
})();
