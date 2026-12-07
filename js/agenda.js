/* ==========================================================================
   agenda.js — Calendário (dia/semana/mês), criação e status dos agendamentos
   Atualização em tempo real via Supabase Realtime.
   ========================================================================== */

window.AgendaUI = (function () {
  const el = App.el, limpar = App.limpar;

  const STATUS = {
    solicitado: { rotulo: "Solicitado", cls: "st-solicitado" },
    confirmado: { rotulo: "Confirmado", cls: "st-confirmado" },
    cancelado:  { rotulo: "Cancelado",  cls: "st-cancelado" },
    concluido:  { rotulo: "Concluído",  cls: "st-concluido" }
  };

  let raiz = null;
  let vista = "dia";
  let foco = App.hoje();
  let regras = [];
  let itens = [];
  let canal = null;
  let atualizando = false;

  /* ------------------------------- Dados ---------------------------------- */
  async function carregarRegras() {
    const { data, error } = await App.sb
      .from("disponibilidade")
      .select("dia_semana, inicio, fim, intervalo_min, ativo")
      .order("dia_semana");
    if (error) throw error;
    regras = data || [];
  }

  function regraDoDia(dia) {
    for (let i = 0; i < regras.length; i++) {
      if (Number(regras[i].dia_semana) === dia.getDay()) return regras[i];
    }
    return null;
  }

  async function carregar(inicio, fim) {
    const { data, error } = await App.sb
      .from("agendamentos")
      .select("*, paciente:pacientes(nome)")
      .gte("data_hora", inicio.toISOString())
      .lte("data_hora", fim.toISOString())
      .order("data_hora", { ascending: true });
    if (error) throw error;
    itens = data || [];
  }

  async function mudarStatus(a, novo) {
    const { error } = await App.sb
      .from("agendamentos").update({ status: novo }).eq("id", a.id);
    if (error) { App.toast(App.msgErro(error), "erro"); return; }
    App.toast("Agendamento " + (STATUS[novo] ? STATUS[novo].rotulo.toLowerCase() : "atualizado") + ".");
    await recarregar();
  }

  async function excluir(a) {
    const { error } = await App.sb.from("agendamentos").delete().eq("id", a.id);
    if (error) { App.toast(App.msgErro(error), "erro"); return; }
    App.toast("Agendamento excluído.");
    await recarregar();
  }

  async function recarregar() {
    if (!raiz) return;
    const r = limites();
    await carregar(r[0], r[1]);
    desenhar();
  }

  function limites() {
    if (vista === "dia") {
      return [new Date(foco.getFullYear(), foco.getMonth(), foco.getDate(), 0, 0, 0),
              new Date(foco.getFullYear(), foco.getMonth(), foco.getDate(), 23, 59, 59)];
    }
    if (vista === "semana") {
      const ini = App.somaDias(foco, -foco.getDay());
      return [new Date(ini.getFullYear(), ini.getMonth(), ini.getDate(), 0, 0, 0),
              new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 6, 23, 59, 59)];
    }
    const ini = new Date(foco.getFullYear(), foco.getMonth(), 1);
    return [new Date(ini.getFullYear(), ini.getMonth(), 1, 0, 0, 0),
            new Date(ini.getFullYear(), ini.getMonth() + 1, 0, 23, 59, 59)];
  }

  /* ----------------------------- Componentes ------------------------------- */
  function chipStatus(st) {
    const s = STATUS[st] || { rotulo: st, cls: "" };
    return el("span", { class: "chip " + s.cls, text: s.rotulo });
  }

  function nomeDe(a) {
    return (a.paciente && a.paciente.nome) || a.paciente_nome || "Paciente";
  }

  function acoesDe(a) {
    const box = el("div", { class: "acoes-cartao" });
    const bot = function (rotulo, cls, fn) {
      return el("button", { class: "mini-btn " + cls, type: "button", text: rotulo,
        onclick: function (e) { e.stopPropagation(); fn(); } });
    };
    if (a.status === "solicitado") {
      box.appendChild(bot("Confirmar", "ok", function () { mudarStatus(a, "confirmado"); }));
      box.appendChild(bot("Recusar", "ruim", function () { mudarStatus(a, "cancelado"); }));
    } else if (a.status === "confirmado") {
      box.appendChild(bot("Concluir", "ok", function () { mudarStatus(a, "concluido"); }));
      box.appendChild(bot("Cancelar", "ruim", function () { mudarStatus(a, "cancelado"); }));
    } else if (a.status === "cancelado") {
      box.appendChild(bot("Reabrir", "ok", function () { mudarStatus(a, "solicitado"); }));
    }
    box.appendChild(bot("Excluir", "ruim", function () {
      App.confirmar("Excluir definitivamente o agendamento de " + nomeDe(a) + "?",
        function () { excluir(a); });
    }));
    return box;
  }

  function cartao(a) {
    const pendente = a.status === "solicitado";
    return el("div", { class: "cartao-ag" + (pendente ? " pendente" : "") + " st-borda-" + a.status },
      el("div", { class: "cartao-ag-topo" },
        el("strong", { class: "hora", text: App.fmtHora(a.data_hora) }),
        chipStatus(a.status),
        el("span", { class: "tipo", text: a.tipo === "online" ? "Online" : "Presencial" })
      ),
      el("div", { class: "cartao-ag-nome", text: nomeDe(a) }),
      a.paciente_contato ? el("div", { class: "cartao-ag-contato", text: a.paciente_contato }) : null,
      a.notas ? el("div", { class: "cartao-ag-notas", text: a.notas }) : null,
      acoesDe(a)
    );
  }

  function slotLivre(d, quando) {
    return el("button", { class: "slot-livre", type: "button",
      onclick: function () { abrirNovo(d, quando); } },
      el("span", { class: "hora", text: App.fmtHora(quando.toISOString()) }),
      el("span", { text: "+ agendar" })
    );
  }

  /* --------------------------- Criar agendamento --------------------------- */
  async function abrirNovo(diaSug, horaSug) {
    const user = await Auth.usuario();
    if (!user) return;

    let pacientes = [];
    try {
      const { data, error } = await App.sb.from("pacientes")
        .select("id, nome, telefone, email").eq("status", "ativo").order("nome");
      if (!error) pacientes = data || [];
    } catch (e) { /* segue sem lista */ }

    const campoPaciente = el("input", { type: "text", id: "ag-paciente",
      placeholder: "Buscar paciente ou digitar nome novo", autocomplete: "off" });
    const dica = el("div", { class: "dica-campo", id: "ag-dica", text: "" });

    const inpData = el("input", { type: "date", id: "ag-data", required: "required",
      value: App.chaveDia(diaSug || foco) });
    const inpHora = el("input", { type: "time", id: "ag-hora", required: "required",
      step: "300", value: horaSug ? App.fmtHora(horaSug.toISOString()) : "09:00" });
    const inpContato = el("input", { type: "text", id: "ag-contato",
      placeholder: "WhatsApp ou e-mail (se paciente novo)" });
    const selTipo = el("select", { id: "ag-tipo" },
      el("option", { value: "presencial", text: "Presencial" }),
      el("option", { value: "online", text: "Online (videochamada)" }));
    const inpNotas = el("textarea", { id: "ag-notas", placeholder: "Observações (opcional)", rows: "2" });

    let escolhido = null;
    campoPaciente.addEventListener("input", function () {
      const v = campoPaciente.value.toLowerCase().trim();
      escolhido = null;
      limpar(dica);
      if (!v) { dica.textContent = ""; return; }
      const achados = pacientes.filter(function (p) {
        return p.nome.toLowerCase().indexOf(v) >= 0;
      }).slice(0, 6);
      if (!achados.length) { dica.textContent = "Novo paciente — informe o contato abaixo."; return; }
      achados.forEach(function (p) {
        dica.appendChild(el("button", { type: "button", class: "dica-item",
          text: p.nome + (p.telefone ? " · " + p.telefone : ""),
          onclick: function () {
            escolhido = p;
            campoPaciente.value = p.nome;
            limpar(dica);
            if (p.telefone) inpContato.value = p.telefone;
          } }));
      });
    });

    const corpo = el("form", { class: "form-modal", onsubmit: function (e) { e.preventDefault(); salvar(); } },
      el("label", { for: "ag-paciente", text: "Paciente *" }), campoPaciente, dica,
      el("div", { class: "linha-campos" },
        el("div", { class: "campo" }, el("label", { for: "ag-data", text: "Data *" }), inpData),
        el("div", { class: "campo" }, el("label", { for: "ag-hora", text: "Horário *" }), inpHora)
      ),
      el("label", { for: "ag-contato", text: "Contato do paciente" }), inpContato,
      el("label", { for: "ag-tipo", text: "Tipo de atendimento" }), selTipo,
      el("label", { for: "ag-notas", text: "Observações" }), inpNotas,
      el("div", { class: "modal-acoes" },
        el("button", { type: "button", class: "btn-secundario", text: "Cancelar",
          onclick: function () { m.fechar(); } }),
        el("button", { type: "submit", class: "btn-primario", text: "Salvar agendamento" })
      )
    );

    const m = App.abrirModal("Novo agendamento", corpo, {});

    async function salvar() {
      const nome = campoPaciente.value.trim();
      const data = inpData.value;
      const hora = inpHora.value;
      if (!nome) { App.toast("Informe o nome do paciente.", "erro"); campoPaciente.focus(); return; }
      if (!data || !hora) { App.toast("Data e horário são obrigatórios.", "erro"); return; }

      const dt = new Date(data + "T" + hora + ":00");
      if (isNaN(dt.getTime())) { App.toast("Horário inválido.", "erro"); return; }

      const dados = {
        profissional_id: user.id,
        data_hora: dt.toISOString(),
        duracao_min: Number(App.config.DURACAO_PADRAO) || 60,
        tipo: selTipo.value,
        status: "confirmado",
        origem: "painel",
        paciente_nome: nome,
        paciente_contato: inpContato.value.trim() || null,
        notas: inpNotas.value.trim() || null,
        paciente_id: escolhido ? escolhido.id : null
      };

      const { error } = await App.sb.from("agendamentos").insert(dados);
      if (error) { App.toast(App.msgErro(error), "erro"); return; }
      m.fechar();
      App.toast("Agendamento criado.");
      const d = new Date(data + "T00:00:00");
      if (vista === "dia") foco = d;
      await recarregar();
    }
  }

  /* -------------------------------- Vistas -------------------------------- */
  function barra() {
    const seg = function (rot, v) {
      return el("button", { type: "button", class: "seg-btn" + (vista === v ? " ativo" : ""),
        text: rot, onclick: function () { vista = v; desenhar(); } });
    };
    let titulo = "";
    if (vista === "dia") titulo = App.rotuloDia(foco);
    else if (vista === "semana") {
      const ini = App.somaDias(foco, -foco.getDay());
      const fim = App.somaDias(ini, 6);
      titulo = ini.getDate() + "/" + (ini.getMonth() + 1) + " – " + fim.getDate() + "/" + (fim.getMonth() + 1);
    } else titulo = App.MESES[foco.getMonth()] + " de " + foco.getFullYear();

    const mover = function (n) {
      if (vista === "dia") foco = App.somaDias(foco, n);
      else if (vista === "semana") foco = App.somaDias(foco, 7 * n);
      else foco = new Date(foco.getFullYear(), foco.getMonth() + n, 1);
      desenhar();
    };

    return el("div", { class: "barra-agenda" },
      el("div", { class: "segmentado" }, seg("Dia", "dia"), seg("Semana", "semana"), seg("Mês", "mês")),
      el("div", { class: "navegar" },
        el("button", { class: "nav-btn", type: "button", "aria-label": "Anterior", text: "‹", onclick: function () { mover(-1); } }),
        el("strong", { class: "titulo-periodo", text: titulo }),
        el("button", { class: "nav-btn", type: "button", text: "›", "aria-label": "Próximo", onclick: function () { mover(1); } }),
        el("button", { class: "btn-primario compacto", type: "button", text: "Hoje",
          onclick: function () { foco = App.hoje(); desenhar(); } })
      ),
      el("button", { class: "btn-primario", type: "button", text: "+ Novo",
        onclick: function () { abrirNovo(foco, null); } })
    );
  }

  function desenharDia() {
    const ini = new Date(foco.getFullYear(), foco.getMonth(), foco.getDate(), 0, 0, 0);
    const fim = new Date(foco.getFullYear(), foco.getMonth(), foco.getDate(), 23, 59, 59);
    const doDia = itens.filter(function (a) {
      const t = new Date(a.data_hora); return t >= ini && t <= fim;
    });

    const regra = regraDoDia(foco);
    const livres = App.gerarSlots(regra, doDia, foco, new Date(), App.config.DURACAO_PADRAO);

    const corpo = el("div", { class: "lista-dia" });

    if (!regra || !regra.ativo) {
      corpo.appendChild(el("div", { class: "vazio" },
        el("strong", { text: "Sem atendimentos neste dia." }),
        el("span", { text: "Você não definiu horários para " + App.DIAS_LONGO[foco.getDay()] +
          ". Ajuste em Configurações → Horários de atendimento." })));
    }

    const eventos = doDia.map(function (a) { return { t: new Date(a.data_hora), ag: a }; })
      .concat(livres.map(function (s) { return { t: s, slot: s }; }))
      .sort(function (x, y) { return x.t - y.t; });

    if (!eventos.length) {
      corpo.appendChild(el("div", { class: "vazio" },
        el("strong", { text: "Dia livre." }),
        el("span", { text: "Nenhum atendimento nem horário disponível." })));
    }

    eventos.forEach(function (ev) {
      if (ev.ag) corpo.appendChild(cartao(ev.ag));
      else corpo.appendChild(slotLivre(foco, ev.slot));
    });

    return corpo;
  }

  function desenharSemana() {
    const ini = App.somaDias(foco, -foco.getDay());
    const grade = el("div", { class: "grade-semana" });
    for (let i = 0; i < 7; i++) {
      const d = App.somaDias(ini, i);
      const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
      const d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
      const doDia = itens.filter(function (a) {
        const t = new Date(a.data_hora); return t >= d0 && t <= d1;
      });
      const ehHoje = App.chaveDia(d) === App.chaveDia(App.hoje());
      const col = el("div", { class: "col-semana" + (ehHoje ? " hoje" : "") },
        el("div", { class: "cab-semana" },
          el("span", { class: "dia-curto", text: App.DIAS_CURTO[d.getDay()] }),
          el("strong", { text: String(d.getDate()) })),
        el("div", { class: "corpo-col" },
          doDia.length ? doDia.map(cartao)
            : el("button", { class: "slot-livre mini", type: "button", text: "livre",
                onclick: function () { abrirNovo(d, null); } }))
      );
      grade.appendChild(col);
    }
    return grade;
  }

  function desenharMes() {
    const primeiro = new Date(foco.getFullYear(), foco.getMonth(), 1);
    const inicio = App.somaDias(primeiro, -primeiro.getDay());
    const grade = el("div", { class: "grade-mes" });

    App.DIAS_CURTO.forEach(function (dn) {
      grade.appendChild(el("div", { class: "cab-mes", text: dn }));
    });

    for (let i = 0; i < 42; i++) {
      const d = App.somaDias(inicio, i);
      const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
      const d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
      const doDia = itens.filter(function (a) {
        const t = new Date(a.data_hora); return t >= d0 && t <= d1;
      });
      const classes = ["cel-mes"];
      if (d.getMonth() !== foco.getMonth()) classes.push("fora");
      if (App.chaveDia(d) === App.chaveDia(App.hoje())) classes.push("hoje");
      if (doDia.some(function (a) { return a.status === "solicitado"; })) classes.push("tem-pendente");

      const cel = el("button", { class: classes.join(" "), type: "button",
        onclick: function () { foco = d; vista = "dia"; desenhar(); } },
        el("span", { class: "num-mes", text: String(d.getDate()) }),
        el("span", { class: " contagem-mes", text: doDia.length ? doDia.length + (doDia.length > 1 ? " agend." : " agend.") : "" })
      );
      grade.appendChild(cel);
    }
    return grade;
  }

  function desenhar() {
    if (!raiz) return;
    limpar(raiz);
    raiz.appendChild(barra());
    raiz.appendChild(vista === "dia" ? desenharDia()
      : vista === "semana" ? desenharSemana() : desenharMes());
  }

  /* ------------------------------ Realtime -------------------------------- */
  function assinar() {
    if (canal) { try { App.sb.removeChannel(canal); } catch (e) {} canal = null; }
    canal = App.sb.channel("agenda-" + Date.now())
      .on("postgres_changes", { event: "*", schema: "public", table: "agendamentos" },
        function () {
          if (atualizando) return;
          atualizando = true;
          setTimeout(function () {
            atualizando = false;
            if (raiz) recarregar();
          }, 700);
        })
      .subscribe();
  }

  /* -------------------------------- Início -------------------------------- */
  async function init(container) {
    raiz = container;
    limpar(raiz);
    raiz.appendChild(el("div", { class: "carregando", text: "Carregando agenda…" }));

    try {
      await carregarRegras();
      const r = limites();
      await carregar(r[0], r[1]);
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

  return { init: init, parar: parar, mudarStatus: mudarStatus };
})();
