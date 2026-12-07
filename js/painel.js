/* ==========================================================================
   painel.js — Bootstrap do painel: login, shell (menu) e roteamento das seções
   ========================================================================== */

window.Painel = (function () {
  const el = App.el, limpar = App.limpar;

  const SECOES = [
    { id: "painel",    rotulo: "Painel",       icone: "▦" },
    { id: "agenda",    rotulo: "Agenda",       icone: "📅" },
    { id: "pacientes", rotulo: "Pacientes",    icone: "👥" },
    { id: "dados",     rotulo: "Dados",        icone: "⇅" },
    { id: "config",    rotulo: "Configurações", icone: "⚙" }
  ];

  const WIDGETS = [
    { id: "hoje",        rotulo: "Agendamentos de hoje" },
    { id: "pendentes",   rotulo: "Solicitações pendentes" },
    { id: "proximos",    rotulo: "Próximos agendamentos" },
    { id: "pacientes",   rotulo: "Total de pacientes" },
    { id: "semana",      rotulo: "Atendimentos da semana" },
    { id: "aniversarios",rotulo: "Aniversariantes do mês" }
  ];

  let perfil = null;
  let raizApp = null;
  let moduloAtual = null;
  let secaoAtual = "painel";
  let preferencias = null;

  /* ============================== BOOT ================================== */
  async function iniciar() {
    raizApp = document.getElementById("app-painel");
    if (!App.configurado) { mostrarAvisoConfig(); return; }

    let sessao = null;
    try { sessao = await Auth.sessao(); } catch (e) { /* tratado abaixo */ }

    if (!sessao) { mostrarLogin(); return; }

    try {
      perfil = await Auth.carregarPerfil();
      preferencias = await Auth.carregarPreferencias();
    } catch (e) {
      App.toast(App.msgErro(e), "erro");
    }
    montarShell();
    Auth.aoMudar(function (evento) {
      if (evento === "SIGNED_OUT") { location.reload(); }
    });
  }

  /* ========================= SEM CONEXÃO =============================== */
  function mostrarAvisoConfig() {
    limpar(raizApp);
    raizApp.appendChild(el("div", { class: "tela-central" },
      el("div", { class: "cartao-login aviso-config" },
        el("div", { class: "logo-painel", text: "Psicologia & Cuidado" }),
        el("h1", { text: "Falta conectar o banco de dados" }),
        el("p", { text: "O painel está pronto — só precisa das chaves gratuitas do Supabase:" }),
        el("ol", { class: "passos" },
          el("li", { text: "Crie sua conta gratuita em app.supabase.com" }),
          el("li", { text: "Crie um projeto e abra SQL Editor → cole o arquivo sql/esquema.sql → Run" }),
          el("li", { text: "Em Settings → API, copie a Project URL e a chave anon" }),
          el("li", { text: "Cole as duas chaves no arquivo js/config.js e salve" })
        ),
        el("p", { class: "dica", text: "Depois, atualize esta página." })
      )
    ));
  }

  /* ============================== LOGIN ================================= */
  function mostrarLogin() {
    limpar(raizApp);
    let modo = "entrar";

    const inpEmail = el("input", { type: "email", id: "login-email",
      placeholder: "seu@email.com", required: "required", autocomplete: "email" });
    const inpSenha = el("input", { type: "password", id: "login-senha",
      placeholder: "Sua senha", required: "required", autocomplete: "current-password" });
    const inpNome = el("input", { type: "text", id: "login-nome",
      placeholder: "Seu nome completo", autocomplete: "name" });
    inpNome.hidden = true;

    const btn = el("button", { class: "btn-primario largo", type: "submit", text: "Entrar" });
    const troca = el("button", { class: "link-btn", type: "button",
      text: "Ainda não tenho conta — criar agora",
      onclick: function () {
        modo = modo === "entrar" ? "criar" : "entrar";
        inpNome.hidden = modo !== "criar";
        btn.textContent = modo === "entrar" ? "Entrar" : "Criar minha conta";
        troca.textContent = modo === "entrar"
          ? "Ainda não tenho conta — criar agora"
          : "Já tenho conta — voltar a entrar";
      } });

    const form = el("form", { class: "form-login", onsubmit: function (e) { e.preventDefault(); enviar(); } },
      inpNome, inpEmail, inpSenha, btn, troca
    );

    async function enviar() {
      btn.disabled = true;
      btn.textContent = modo === "entrar" ? "Entrando…" : "Criando…";
      try {
        if (modo === "entrar") {
          await Auth.entrar(inpEmail.value, inpSenha.value);
        } else {
          if (!inpNome.value.trim()) { App.toast("Digite seu nome.", "erro"); return; }
          if (!App.validarEmail(inpEmail.value)) { App.toast("E-mail inválido.", "erro"); return; }
          if (inpSenha.value.length < 6) { App.toast("A senha precisa de ao menos 6 caracteres.", "erro"); return; }
          const r = await Auth.criarConta(inpNome.value.trim(), inpEmail.value, inpSenha.value);
          if (r.session) {
            App.toast("Conta criada! Bem-vindo(a).");
          } else {
            App.toast("Conta criada! Confirme seu e-mail (caixa de entrada) e entre em seguida.");
            modo = "entrar";
            inpNome.hidden = true;
            btn.textContent = "Entrar";
          }
        }
        const sessao = await Auth.sessao();
        if (sessao) {
          perfil = await Auth.carregarPerfil();
          preferencias = await Auth.carregarPreferencias();
          montarShell();
        }
      } catch (err) {
        App.toast(App.msgErro(err), "erro");
      } finally {
        btn.disabled = false;
        btn.textContent = modo === "entrar" ? "Entrar" : "Criar minha conta";
      }
    }

    limpar(raizApp);
    raizApp.appendChild(el("div", { class: "tela-central" },
      el("div", { class: "cartao-login" },
        el("div", { class: "logo-painel", text: "Psicologia & Cuidado" }),
        el("h1", { text: "Painel da profissional" }),
        el("p", { class: "sub-login", text: "Acesse para ver agenda, pacientes e dados." }),
        form
      )
    ));
  }

  /* ============================== SHELL ================================= */
  function montarShell() {
    limpar(raizApp);

    const nav = el("nav", { class: "menu-lateral", id: "menu-lateral" });
    SECOES.forEach(function (s) {
      nav.appendChild(el("a", { href: "#/" + s.id, class: "item-menu", dataset: { secao: s.id },
        onclick: function () { fecharMenuMobile(); } },
        el("span", { class: "icone", text: s.icone }),
        el("span", { text: s.rotulo })));
    });
    nav.appendChild(el("button", { class: "item-menu sair", type: "button",
      onclick: async function () {
        await Auth.sair();
        location.reload();
      } },
      el("span", { class: "icone", text: "⏻" }),
      el("span", { text: "Sair" })));

    const titulo = el("strong", { class: "titulo-topo", text: "Painel" });

    const btnMenu = el("button", { class: "btn-hamburguer", "aria-label": "Abrir menu",
      type: "button", text: "☰",
      onclick: function () { document.body.classList.toggle("menu-aberto"); } });

    const topo = el("header", { class: "topo-painel" },
      btnMenu, titulo,
      el("span", { class: "perfil-topo", text: (perfil && perfil.nome) || "Minha conta" })
    );

    const conteudo = el("main", { class: "conteudo-painel", id: "conteudo-painel" });

    raizApp.appendChild(el("div", { class: "layout-painel" },
      el("aside", { class: "lateral" },
        el("div", { class: "logo-painel", text: "Psicologia & Cuidado" }),
        nav
      ),
      el("div", { class: "principal" }, topo, conteudo)
    ));
    raizApp.appendChild(el("div", { class: "veu-menu", onclick: fecharMenuMobile }));

    window.addEventListener("hashchange", rotear);
    rotear();
  }

  function fecharMenuMobile() { document.body.classList.remove("menu-aberto"); }

  function rotear() {
    const bruto = (location.hash || "#/painel").replace(/^#\/?/, "");
    const alvo = SECOES.some(function (s) { return s.id === bruto; }) ? bruto : "painel";
    secaoAtual = alvo;

    document.querySelectorAll(".item-menu").forEach(function (a) {
      a.classList.toggle("ativo", a.dataset.secao === alvo);
    });

    const secao = SECOES.filter(function (s) { return s.id === alvo; })[0];
    if (secao) tituloTopo(secao.rotulo);

    const conteudo = document.getElementById("conteudo-painel");
    if (!conteudo) return;
    if (moduloAtual && moduloAtual.parar) moduloAtual.parar();
    moduloAtual = null;
    limpar(conteudo);

    if (alvo === "painel") moduloAtual = { init: initDashboard };
    else if (alvo === "agenda") moduloAtual = AgendaUI;
    else if (alvo === "pacientes") moduloAtual = PacientesUI;
    else if (alvo === "dados") moduloAtual = DadosUI;
    else if (alvo === "config") moduloAtual = ConfigUI;

    moduloAtual.init(conteudo);
  }

  function tituloTopo(txt) {
    const t = document.querySelector(".titulo-topo");
    if (t) t.textContent = txt;
  }

  /* =========================== DASHBOARD =============================== */
  async function initDashboard(conteudo) {
    limpar(conteudo);

    const hora = new Date().getHours();
    const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";

    const cabecalho = el("div", { class: "cabecalho-dashboard" },
      el("div", {},
        el("h1", { text: saudacao + ", " + ((perfil && perfil.nome) || "").split(" ")[0] + "." }),
        el("p", { class: "data-hoje", text: new Date().toLocaleDateString("pt-BR",
          { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) })
      ),
      el("button", { class: "btn-secundario", type: "button", text: "⚙ Configurar widgets",
        onclick: abrirConfigWidgets })
    );
    conteudo.appendChild(cabecalho);

    if (!App.configurado) { App.semConexao(function (n) { conteudo.appendChild(n); }); return; }

    const grade = el("div", { class: "grade-widgets" });
    conteudo.appendChild(grade);

    const visiveis = ordemWidgets();

    if (!visiveis.length) {
      grade.appendChild(el("div", { class: "vazio" },
        el("strong", { text: "Todos os widgets estão ocultos." }),
        el("span", { text: "Clique em “Configurar widgets” para escolher o que ver." })));
      return;
    }

    grade.appendChild(el("div", { class: "carregando", text: "Carregando indicadores…" }));

    try {
      const dados = await carregarDadosDashboard();
      limpar(grade);
      visiveis.forEach(function (id) {
        grade.appendChild(montarWidget(id, dados));
      });
    } catch (e) {
      limpar(grade);
      grade.appendChild(el("div", { class: "erro-painel", text: App.msgErro(e) }));
    }
  }

  function ordemWidgets() {
    const padrao = WIDGETS.map(function (w) { return w.id; });
    const salvo = preferencias && preferencias.widgets;
    if (!Array.isArray(salvo)) return padrao;
    const conhecidos = salvo.filter(function (id) { return padrao.indexOf(id) >= 0; });
    padrao.forEach(function (id) { if (conhecidos.indexOf(id) < 0) conhecidos.push(id); });
    return conhecidos;
  }

  async function carregarDadosDashboard() {
    const user = await Auth.usuario();
    const agora = new Date();
    const h0 = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 0, 0, 0);
    const h1 = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 23, 59, 59);
    const semIni = App.somaDias(h0, -h0.getDay());
    const semFim = new Date(semIni.getFullYear(), semIni.getMonth(), semIni.getDate() + 6, 23, 59, 59);

    const [hoje, semana, pendentes, proximos, contagem, aniv] = await Promise.all([
      App.sb.from("agendamentos").select("*")
        .gte("data_hora", h0.toISOString()).lte("data_hora", h1.toISOString())
        .order("data_hora"),
      App.sb.from("agendamentos").select("data_hora, status")
        .gte("data_hora", semIni.toISOString()).lte("data_hora", semFim.toISOString()),
      App.sb.from("agendamentos").select("*")
        .eq("status", "solicitado").order("data_hora").limit(8),
      App.sb.from("agendamentos").select("*")
        .gt("data_hora", agora.toISOString()).order("data_hora").limit(5),
      App.sb.from("pacientes").select("id", { count: "exact", head: true }).eq("status", "ativo"),
      App.sb.from("pacientes").select("nome, nascimento").not("nascimento", "is", null)
    ]);

    const erros = [hoje, semana, pendentes, proximos, contagem, aniv]
      .filter(function (r) { return r.error; });
    if (erros.length) throw erros[0].error;

    const mesAtual = agora.getMonth();
    return {
      hoje: hoje.data || [],
      semana: semana.data || [],
      pendentes: pendentes.data || [],
      proximos: proximos.data || [],
      totalPacientes: contagem.count || 0,
      aniversarios: (aniv.data || []).filter(function (p) {
        const d = new Date(p.nascimento + "T12:00:00");
        return d.getMonth() === mesAtual;
      })
    };
  }

  function cartaoWidget(rotulo, classe, corpo) {
    return el("section", { class: "widget " + (classe || "") },
      el("h2", { class: "titulo-widget", text: rotulo }),
      corpo
    );
  }

  function montarWidget(id, d) {
    if (id === "hoje") {
      const corpo = el("div", { class: "corpo-widget" });
      if (!d.hoje.length) corpo.appendChild(el("p", { class: "vazio-inline", text: "Nenhum agendamento hoje." }));
      d.hoje.forEach(function (a) {
        corpo.appendChild(el("div", { class: "linha-ag" },
          el("strong", { class: "hora", text: App.fmtHora(a.data_hora) }),
          el("span", { class: "nome", text: a.paciente_nome || "Paciente" }),
          chipSimples(a.status)));
      });
      return cartaoWidget("Hoje", "w-hoje", corpo);
    }

    if (id === "pendentes") {
      const corpo = el("div", { class: "corpo-widget" });
      if (!d.pendentes.length) corpo.appendChild(el("p", { class: "vazio-inline", text: "Nenhuma solicitação pendente. 🎉" }));
      d.pendentes.forEach(function (a) {
        corpo.appendChild(el("div", { class: "linha-ag pendente" },
          el("strong", { class: "hora", text: App.fmtDataHora(a.data_hora) }),
          el("span", { class: "nome", text: a.paciente_nome || "Paciente" }),
          el("div", { class: "acoes-cartao" },
            el("button", { class: "mini-btn ok", type: "button", text: "Confirmar",
              onclick: function () { confirmarRapido(a); } }),
            el("button", { class: "mini-btn ruim", type: "button", text: "Recusar",
              onclick: function () { recusarRapido(a); } }))));
      });
      return cartaoWidget("Solicitações pendentes", "w-pendentes", corpo);
    }

    if (id === "proximos") {
      const corpo = el("div", { class: "corpo-widget" });
      if (!d.proximos.length) corpo.appendChild(el("p", { class: "vazio-inline", text: "Nada agendado para frente." }));
      d.proximos.forEach(function (a) {
        corpo.appendChild(el("div", { class: "linha-ag" },
          el("strong", { class: "hora", text: App.fmtDataHora(a.data_hora) }),
          el("span", { class: "nome", text: a.paciente_nome || "Paciente" }),
          chipSimples(a.status)));
      });
      return cartaoWidget("Próximos agendamentos", "w-proximos", corpo);
    }

    if (id === "pacientes") {
      return cartaoWidget("Pacientes ativos", "w-pacientes",
        el("div", { class: "numero-destaque" },
          el("span", { class: "numero", text: String(d.totalPacientes) }),
          el("span", { class: "legenda", text: d.totalPacientes === 1 ? "paciente ativo" : "pacientes ativos" })));
    }

    if (id === "semana") {
      const h0 = App.hoje();
      const ini = App.somaDias(h0, -h0.getDay());
      const contagens = [0, 0, 0, 0, 0, 0, 0];
      d.semana.forEach(function (a) {
        const dia = new Date(a.data_hora).getDay();
        if (a.status !== "cancelado") contagens[dia]++;
      });
      const max = Math.max.apply(null, contagens.concat([1]));
      const barras = el("div", { class: "barras" });
      contagens.forEach(function (n, i) {
        barras.appendChild(el("div", { class: "barra-col" },
          el("span", { class: "valor-barra", text: n ? String(n) : "" }),
          el("div", { class: "barra", style: "height:" + Math.round((n / max) * 100) + "%" }),
          el("span", { class: "rot-barra", text: App.DIAS_CURTO[i] })));
      });
      return cartaoWidget("Atendimentos da semana", "w-semana", barras);
    }

    if (id === "aniversarios") {
      const corpo = el("div", { class: "corpo-widget" });
      if (!d.aniversarios.length) {
        corpo.appendChild(el("p", { class: "vazio-inline", text: "Nenhum aniversariante este mês." }));
      } else {
        d.aniversarios.sort(function (a, b) {
          return new Date(a.nascimento).getDate() - new Date(b.nascimento).getDate();
        }).forEach(function (p) {
          const dt = new Date(p.nascimento + "T12:00:00");
          corpo.appendChild(el("div", { class: "linha-ag" },
            el("strong", { class: "hora", text: dt.getDate() + "/" + (dt.getMonth() + 1) }),
            el("span", { class: "nome", text: p.nome })));
        });
      }
      return cartaoWidget("Aniversariantes do mês", "w-aniv", corpo);
    }

    return cartaoWidget("Widget", "", el("p", { text: "—" }));
  }

  function chipSimples(st) {
    const r = { solicitado: "Solicitado", confirmado: "Confirmado",
                cancelado: "Cancelado", concluido: "Concluído" }[st] || st;
    return el("span", { class: "chip st-" + st, text: r });
  }

  async function confirmarRapido(a) {
    try { await AgendaUI.mudarStatus(a, "confirmado"); rotear(); }
    catch (e) { App.toast(App.msgErro(e), "erro"); }
  }
  async function recusarRapido(a) {
    try { await AgendaUI.mudarStatus(a, "cancelado"); rotear(); }
    catch (e) { App.toast(App.msgErro(e), "erro"); }
  }

  /* ------------------------ Configurar widgets -------------------------- */
  async function abrirConfigWidgets() {
    const atual = ordemWidgets();
    const visiveis = atual.slice();
    let algumSalvo = Array.isArray(preferencias && preferencias.widgets);

    const lista = el("div", { class: "lista-widgets" });

    function redesenhar() {
      limpar(lista);
      if (!visiveis.length) {
        lista.appendChild(el("p", { class: "vazio-inline", text: "Nenhum widget selecionado." }));
      }
      visiveis.forEach(function (id, i) {
        const w = WIDGETS.filter(function (x) { return x.id === id; })[0];
        lista.appendChild(el("div", { class: "item-widget" },
          el("span", { text: w.rotulo }),
          el("div", {},
            el("button", { class: "mini-btn", type: "button", text: "↑",
              "aria-label": "Subir", disabled: i === 0 ? "disabled" : null,
              onclick: function () {
                const t = visiveis[i - 1]; visiveis[i - 1] = visiveis[i]; visiveis[i] = t; redesenhar();
              } }),
            el("button", { class: "mini-btn", type: "button", text: "↓",
              "aria-label": "Descer", disabled: i === visiveis.length - 1 ? "disabled" : null,
              onclick: function () {
                const t = visiveis[i + 1]; visiveis[i + 1] = visiveis[i]; visiveis[i] = t; redesenhar();
              } }),
            el("button", { class: "mini-btn ruim", type: "button", text: "Ocultar",
              onclick: function () { visiveis.splice(i, 1); redesenhar(); } }))));
      });

      const ocultos = WIDGETS.filter(function (w) { return visiveis.indexOf(w.id) < 0; });
      ocultos.forEach(function (w) {
        lista.appendChild(el("div", { class: "item-widget oculto" },
          el("span", { text: w.rotulo }),
          el("button", { class: "mini-btn ok", type: "button", text: "Mostrar",
            onclick: function () { visiveis.push(w.id); redesenhar(); } })));
      });
    }
    redesenhar();

    const corpo = el("div", {},
      el("p", { class: "dica", text: "Escolha quais widgets aparecem e em que ordem. " +
        "A preferência fica salva na sua conta e acompanha você em qualquer dispositivo." }),
      lista,
      el("div", { class: "modal-acoes" },
        el("button", { class: "btn-secundario", type: "button", text: "Cancelar",
          onclick: function () { m.fechar(); } }),
        el("button", { class: "btn-primario", type: "button", text: "Salvar",
          onclick: async function () {
            try {
              await Auth.salvarPreferencias({ widgets: visiveis });
              preferencias = { widgets: visiveis };
              algumSalvo = true;
              m.fechar();
              App.toast("Preferência salva na sua conta.");
              rotear();
            } catch (e) {
              if (algumSalvo) {
                preferencias = { widgets: visiveis };
                m.fechar();
                App.toast("Salvo neste dispositivo (não foi possível sincronizar).");
                rotear();
              } else App.toast(App.msgErro(e), "erro");
            }
          } }))
    );

    const m = App.abrirModal("Configurar widgets", corpo, {});
  }

  /* ============================== START ================================ */
  document.addEventListener("DOMContentLoaded", iniciar);

  return { iniciar: iniciar };
})();
