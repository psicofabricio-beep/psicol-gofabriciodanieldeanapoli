/* ==========================================================================
   pacientes.js — Lista, busca, cadastro e exclusão de pacientes
   ========================================================================== */

window.PacientesUI = (function () {
  const el = App.el, limpar = App.limpar;

  let raiz = null;
  let busca = "";
  let filtro = "ativo";
  let itens = [];
  let canal = null;

  /* -------------------------------- Dados --------------------------------- */
  async function carregar() {
    let q = App.sb.from("pacientes")
      .select("*")
      .order("nome", { ascending: true });

    if (filtro !== "todos") q = q.eq("status", filtro);
    if (busca) {
      const b = busca.replace(/[%_,()]/g, " ").trim();
      if (b) q = q.or("nome.ilike.%" + b + "%,telefone.ilike.%" + b + "%,email.ilike.%" + b + "%");
    }

    const { data, error } = await q.limit(300);
    if (error) throw error;
    itens = data || [];
  }

  async function salvar(dados, id) {
    const user = await Auth.usuario();
    if (!user) throw new Error("Sessão expirada.");

    if (id) {
      const { error } = await App.sb.from("pacientes").update(dados).eq("id", id);
      if (error) throw error;
    } else {
      dados.profissional_id = user.id;
      const { error } = await App.sb.from("pacientes").insert(dados);
      if (error) throw error;
    }
    await carregar();
  }

  async function excluir(id) {
    const { error } = await App.sb.from("pacientes").delete().eq("id", id);
    if (error) throw error;
    await carregar();
  }

  /* ------------------------------ Formulário ------------------------------ */
  function abrirForm(p) {
    const e = function (id, tipo, valor, placeholder) {
      return el("input", { type: tipo, id: id, value: valor || "",
        placeholder: placeholder || "", autocomplete: "off" });
    };

    const inpNome = e("p-nome", "text", p && p.nome, "Nome completo *");
    const inpTel = e("p-tel", "tel", p && p.telefone, "(00) 00000-0000");
    const inpEmail = e("p-email", "email", p && p.email, "email@exemplo.com");
    const inpNasc = e("p-nasc", "date", p && p.nascimento);
    const inpObs = el("textarea", { id: "p-obs", rows: "3",
      placeholder: "Observações clínicas, preferências de contato…" });
    if (p && p.observacoes) inpObs.value = p.observacoes;

    const selStatus = el("select", { id: "p-status" },
      el("option", { value: "ativo", text: "Ativo" }),
      el("option", { value: "inativo", text: "Inativo" }));
    selStatus.value = (p && p.status) || "ativo";

    const form = el("form", { class: "form-modal", onsubmit: function (ev) { ev.preventDefault(); gravar(); } },
      el("label", { for: "p-nome", text: "Nome *" }), inpNome,
      el("div", { class: "linha-campos" },
        el("div", { class: "campo" }, el("label", { for: "p-tel", text: "Telefone" }), inpTel),
        el("div", { class: "campo" }, el("label", { for: "p-nasc", text: "Nascimento" }), inpNasc)
      ),
      el("label", { for: "p-email", text: "E-mail" }), inpEmail,
      el("label", { for: "p-status", text: "Situação" }), selStatus,
      el("label", { for: "p-obs", text: "Observações" }), inpObs,
      el("div", { class: "modal-acoes" },
        el("button", { type: "button", class: "btn-secundario", text: "Cancelar",
          onclick: function () { m.fechar(); } }),
        el("button", { type: "submit", class: "btn-primario",
          text: p ? "Salvar alterações" : "Cadastrar paciente" })
      )
    );

    const m = App.abrirModal(p ? "Editar paciente" : "Novo paciente", form, {});

    async function gravar() {
      const nome = inpNome.value.trim();
      if (!nome) { App.toast("Informe o nome do paciente.", "erro"); inpNome.focus(); return; }

      const dados = {
        nome: nome,
        telefone: inpTel.value.trim() || null,
        email: inpEmail.value.trim() || null,
        nascimento: inpNasc.value || null,
        observacoes: inpObs.value.trim() || null,
        status: selStatus.value
      };

      try {
        await salvar(dados, p ? p.id : null);
        m.fechar();
        App.toast(p ? "Paciente atualizado." : "Paciente cadastrado.");
        desenhar();
      } catch (err) {
        App.toast(App.msgErro(err), "erro");
      }
    }
  }

  /* ------------------------------- Detalhe -------------------------------- */
  async function abrirDetalhe(p) {
    const corpo = el("div", { class: "detalhe-paciente" },
      el("div", { class: "carregando", text: "Carregando…" }));
    const m = App.abrirModal(p.nome, corpo, {});

    try {
      const { data, error } = await App.sb.from("agendamentos")
        .select("data_hora, status, tipo")
        .eq("paciente_id", p.id)
        .order("data_hora", { ascending: false })
        .limit(12);
      if (error) throw error;

      limpar(corpo);
      corpo.appendChild(el("div", { class: "info-paciente" },
        p.telefone ? el("p", { text: "📱 " + p.telefone }) : null,
        p.email ? el("p", { text: "✉️ " + p.email }) : null,
        p.nascimento ? el("p", { text: "🎂 " + App.fmtData(p.nascimento) }) : null,
        p.observacoes ? el("p", { class: "obs", text: p.observacoes }) : null
      ));

      corpo.appendChild(el("h4", { class: "sub", text: "Histórico de atendimentos" }));
      if (!data || !data.length) {
        corpo.appendChild(el("p", { class: "vazio-inline", text: "Nenhum agendamento registrado." }));
      } else {
        data.forEach(function (a) {
          const s = { solicitado: "st-solicitado", confirmado: "st-confirmado",
                      cancelado: "st-cancelado", concluido: "st-concluido" }[a.status] || "";
          corpo.appendChild(el("div", { class: "linha-historico" },
            el("span", { text: App.fmtDataHora(a.data_hora) }),
            el("span", { class: "chip " + s, text: a.status }),
            el("span", { text: a.tipo === "online" ? "Online" : "Presencial" })
          ));
        });
      }

      corpo.appendChild(el("div", { class: "modal-acoes" },
        el("button", { class: "btn-secundario", type: "button", text: "Fechar",
          onclick: function () { m.fechar(); } }),
        el("button", { class: "btn-primario", type: "button", text: "Editar",
          onclick: function () { m.fechar(); abrirForm(p); } })
      ));
    } catch (err) {
      limpar(corpo);
      corpo.appendChild(el("div", { class: "erro-painel", text: App.msgErro(err) }));
    }
  }

  /* -------------------------------- Lista --------------------------------- */
  function barra() {
    const inpBusca = el("input", { type: "search", class: "busca",
      placeholder: "Buscar por nome, telefone ou e-mail…", value: busca });
    let temporizador = null;
    inpBusca.addEventListener("input", function () {
      clearTimeout(temporizador);
      temporizador = setTimeout(async function () {
        busca = inpBusca.value;
        try { await carregar(); desenhar(inpBusca); } catch (e) { App.toast(App.msgErro(e), "erro"); }
      }, 350);
    });

    const sel = el("select", { class: "filtro",
      onchange: async function () {
        filtro = sel.value;
        try { await carregar(); desenhar(); } catch (e) { App.toast(App.msgErro(e), "erro"); }
      } },
      el("option", { value: "ativo", text: "Ativos" }),
      el("option", { value: "inativo", text: "Inativos" }),
      el("option", { value: "todos", text: "Todos" }));
    sel.value = filtro;

    return el("div", { class: "barra-lista" },
      inpBusca, sel,
      el("span", { class: "contagem", text: itens.length + (itens.length === 1 ? " paciente" : " pacientes") }),
      el("button", { class: "btn-primario", type: "button", text: "+ Novo",
        onclick: function () { abrirForm(null); } })
    );
  }

  function linhaTabela(p) {
    return el("tr", { class: "linha-paciente",
      onclick: function () { abrirDetalhe(p); } },
      el("td", { class: "cel-nome" },
        el("strong", { text: p.nome }),
        p.nascimento ? el("span", { class: "sublinha", text: "Nasc. " + App.fmtData(p.nascimento) }) : null),
      el("td", { text: p.telefone || "—" }),
      el("td", { text: p.email || "—" }),
      el("td", {},
        el("span", { class: "chip " + (p.status === "ativo" ? "st-confirmado" : "st-cancelado"),
          text: p.status === "ativo" ? "Ativo" : "Inativo" })),
      el("td", { class: "cel-acoes" },
        el("button", { class: "mini-btn", type: "button", text: "Editar",
          onclick: function (ev) { ev.stopPropagation(); abrirForm(p); } }),
        el("button", { class: "mini-btn ruim", type: "button", text: "Excluir",
          onclick: function (ev) {
            ev.stopPropagation();
            App.confirmar("Excluir " + p.nome + "? Os agendamentos dele serão mantidos no histórico.",
              async function () {
                try { await excluir(p.id); App.toast("Paciente excluído."); desenhar(); }
                catch (err) { App.toast(App.msgErro(err), "erro"); }
              });
          } })
      )
    );
  }

  function cartaoPaciente(p) {
    return el("button", { class: "cartao-paciente", type: "button",
      onclick: function () { abrirDetalhe(p); } },
      el("div", { class: "cp-topo" },
        el("strong", { text: p.nome }),
        el("span", { class: "chip " + (p.status === "ativo" ? "st-confirmado" : "st-cancelado"),
          text: p.status === "ativo" ? "Ativo" : "Inativo" })),
      el("div", { class: "cp-linha", text: p.telefone || p.email || "Sem contato" })
    );
  }

  function desenhar(focoBusca) {
    if (!raiz) return;
    const focado = document.activeElement === focoBusca;
    const pos = focoBusca ? focoBusca.selectionStart : null;

    limpar(raiz);
    raiz.appendChild(barra());

    if (!itens.length) {
      raiz.appendChild(el("div", { class: "vazio" },
        el("strong", { text: busca ? "Nada encontrado." : "Nenhum paciente ainda." }),
        el("span", { text: busca ? "Tente outro termo de busca." :
          "Cadastre o primeiro paciente ou importe sua lista em Dados." })));
      return;
    }

    /* Tabela no desktop, cartões no mobile — os dois existem no DOM,
       o CSS decide qual aparece (adaptativo). */
    const tabela = el("table", { class: "tabela-pacientes" },
      el("thead", {}, el("tr", {},
        el("th", { text: "Paciente" }), el("th", { text: "Telefone" }),
        el("th", { text: "E-mail" }), el("th", { text: "Situação" }),
        el("th", { text: "Ações" }))),
      el("tbody", {}, itens.map(linhaTabela))
    );

    const cartoes = el("div", { class: "cartoes-paciente" }, itens.map(cartaoPaciente));

    raiz.appendChild(tabela);
    raiz.appendChild(cartoes);

    if (focado && focoBusca && focoBusca.parentNode) {
      const novo = raiz.querySelector(".busca");
      if (novo) { novo.focus(); if (pos !== null) novo.setSelectionRange(pos, pos); }
    }
  }

  /* ------------------------------ Realtime -------------------------------- */
  function assinar() {
    if (canal) { try { App.sb.removeChannel(canal); } catch (e) {} canal = null; }
    canal = App.sb.channel("pacientes-" + Date.now())
      .on("postgres_changes", { event: "*", schema: "public", table: "pacientes" },
        function () { carregar().then(function () { if (raiz) desenhar(); }).catch(function () {}); })
      .subscribe();
  }

  /* -------------------------------- Início -------------------------------- */
  async function init(container) {
    raiz = container;
    limpar(raiz);
    raiz.appendChild(el("div", { class: "carregando", text: "Carregando pacientes…" }));
    try {
      await carregar();
      desenhar();
      assinar();
    } catch (e) {
      limpar(raiz);
      raiz.appendChild(el("div", { class: "erro-painel", text: App.msgErro(e) }));
    }
  }

  function parar() {
    raiz = null;
    if (canal) { try { App.sb.removeChannel(canal); } catch (e) {} canal = null; }
  }

  return { init: init, parar: parar };
})();
