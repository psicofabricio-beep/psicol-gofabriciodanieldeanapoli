/* ==========================================================================
   core.js — Cliente Supabase + utilitários compartilhados por todas as páginas
   Regras de segurança: DOM montado só com textContent (nunca innerHTML com
   dados de pacientes), links externos sempre com noopener.
   ========================================================================== */

(function () {
  const cfg = window.APP_CONFIG || {};
  const preenchido = function (v) {
    return typeof v === "string" && v.length > 0 && !/^COLE_AQUI/.test(v);
  };
  const configurado = preenchido(cfg.SUPABASE_URL) && preenchido(cfg.SUPABASE_ANON_KEY) && !!window.supabase;

  let sb = null;
  if (configurado) {
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  /* ------------------------------- DOM seguro ------------------------------ */
  function el(tag, attrs) {
    const n = document.createElement(tag);
    const filhos = Array.prototype.slice.call(arguments, 2);

    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === "class") n.className = v;
        else if (k === "text") n.textContent = v;
        else if (k === "html") n.textContent = v; // bloqueado de propósito
        else if (k.slice(0, 2) === "on" && typeof v === "function") n.addEventListener(k.slice(2), v);
        else if (k === "dataset") Object.keys(v).forEach(function (d) { n.dataset[d] = v[d]; });
        else n.setAttribute(k, v);
      });
    }

    filhos.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) { c.forEach(function (x) { if (x) n.appendChild(x); }); return; }
      n.appendChild(typeof c === "string" || typeof c === "number"
        ? document.createTextNode(String(c)) : c);
    });
    return n;
  }

  function limpar(no) { while (no && no.firstChild) no.removeChild(no.firstChild); return no; }

  /* -------------------------------- Avisos --------------------------------- */
  let toastTimer = null;
  function toast(msg, tipo) {
    let box = document.getElementById("toast-global");
    if (!box) {
      box = el("div", { id: "toast-global", role: "status", "aria-live": "polite" });
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.className = "visivel " + (tipo || "ok");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.className = ""; }, 4500);
  }

  /* -------------------------------- Datas ---------------------------------- */
  const DOIS = function (n) { return String(n).padStart(2, "0"); };

  function fmtData(iso) {
    /* Data pura (YYYY-MM-DD): formata sem passar por Date, senão o fuso
       UTC faz o dia virar para o anterior (ex.: 05/03 vira 04/03). */
    const s = String(iso === null || iso === undefined ? "" : iso);
    const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (soData) return soData[3] + "/" + soData[2] + "/" + soData[1];
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  function fmtHora(iso) {
    return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  function fmtDataHora(iso) { return fmtData(iso) + " às " + fmtHora(iso); }

  const DIAS_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const DIAS_LONGO = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
                 "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  function chaveDia(d) { return d.getFullYear() + "-" + DOIS(d.getMonth() + 1) + "-" + DOIS(d.getDate()); }
  function hoje() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function somaDias(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  function rotuloDia(d) {
    const h = hoje();
    if (chaveDia(d) === chaveDia(h)) return "hoje";
    if (chaveDia(d) === chaveDia(somaDias(h, 1))) return "amanhã";
    return DIAS_LONGO[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()];
  }

  /* ------------------------------ Validações ------------------------------- */
  function validarEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
  }
  function soDigitos(v) { return String(v || "").replace(/\D+/g, ""); }

  function normalizarTelefone(v) {
    let d = soDigitos(v);
    if (d.length > 11 && d.slice(0, 2) === "55") d = d.slice(2);
    if (d.length === 10) d = d.slice(0, 2) + "9" + d.slice(2);
    if (d.length === 11) {
      return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    }
    return String(v || "").trim();
  }

  /* -------------------------------- Erros ---------------------------------- */
  function msgErro(err) {
    if (!err) return "Erro inesperado. Tente novamente.";
    const cod = err.code || (err.error_code || "");
    const m = String(err.message || "");

    if (cod === "23505" || /duplicate key|unique constraint/i.test(m))
      return "Esse horário acabou de ser ocupado por outra pessoa. Escolha outro.";
    if (cod === "42501" || /row-level security|permission denied/i.test(m))
      return "Sem permissão para essa ação. Verifique seu login.";
    if (/Failed to fetch|NetworkError|fetch failed|ENOTFOUND/i.test(m))
      return "Sem conexão com o servidor. Verifique sua internet.";
    if (cod === "invalid_credentials" || /Invalid login credentials/i.test(m))
      return "E-mail ou senha incorretos.";
    if (cod === "user_already_exists" || /already been registered/i.test(m))
      return "Já existe uma conta com esse e-mail.";
    if (cod === "weak_password" || /password should be at least/i.test(m))
      return "A senha precisa de ao menos 6 caracteres.";
    if (cod === "email_not_confirmed")
      return "Confirme seu e-mail antes de entrar (verifique a caixa de entrada).";
    if (cod === "23503" || /foreign key/i.test(m))
      return "Registro relacionado não foi encontrado.";
    if (m.length > 0 && m.length < 160) return m;
    return "Erro inesperado. Tente novamente.";
  }

  /* -------------------------- Slots de horário ----------------------------- */
  /* Gera os livres de um dia, descontando os ocupados.
     regra: {inicio:"09:00", fim:"18:00", intervalo_min:60}
     ocupados: [{data_hora:ISO, duracao_min, status}] */
  function gerarSlots(regra, ocupados, dia, agora, duracaoPadrao) {
    if (!regra || !regra.ativo) return [];
    const partes = function (s) { return String(s).split(":").map(Number); };
    const ini = partes(regra.inicio);
    const fim = partes(regra.fim);
    const inicioMin = ini[0] * 60 + ini[1];
    const fimMin = fim[0] * 60 + fim[1];
    const passo = Number(regra.intervalo_min) || 60;
    const dur = Number(duracaoPadrao) || 60;
    const agoraMs = agora ? agora.getTime() : 0;

    const ativos = (ocupados || []).filter(function (a) {
      return a.status === "solicitado" || a.status === "confirmado";
    }).map(function (a) {
      const i = new Date(a.data_hora).getTime();
      return { i: i, f: i + (Number(a.duracao_min) || dur) * 60000 };
    });

    const saida = [];
    for (let t = inicioMin; t + passo <= fimMin; t += passo) {
      const s = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Math.floor(t / 60), t % 60, 0, 0);
      const e = new Date(s.getTime() + passo * 60000);
      const bate = ativos.some(function (a) { return s.getTime() < a.f && a.i < e.getTime(); });
      if (!bate && s.getTime() > agoraMs) saida.push(s);
    }
    return saida;
  }

  /* -------------------------- Erro de conexão ------------------------------ */
  function semConexao(onRender) {
    const aviso = el("div", { class: "sem-conexao" },
      el("strong", { text: "Sistema aguardando conexão." }),
      el("span", {
        text: " Cole as chaves do Supabase em js/config.js para começar a salvar dados. " +
              "Enquanto isso, você pode conhecer as telas."
      })
    );
    onRender(aviso);
  }

  /* -------------------------------- Modais -------------------------------- */
  function abrirModal(titulo, corpo, opcoes) {
    opcoes = opcoes || {};
    let fundo = null;

    function fechar() {
      if (fundo && fundo.parentNode) fundo.parentNode.removeChild(fundo);
      document.body.style.overflow = "";
      document.removeEventListener("keydown", aoEsc);
    }
    function aoEsc(e) { if (e.key === "Escape") fechar(); }

    fundo = el("div", {
      class: "modal-fundo",
      onclick: function (e) { if (e.target === fundo && opcoes.fecharFora !== false) fechar(); }
    },
      el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": titulo },
        el("div", { class: "modal-cabecalho" },
          el("h3", { text: titulo }),
          el("button", { class: "modal-fechar", "aria-label": "Fechar", text: "\u00d7", type: "button", onclick: fechar })
        ),
        el("div", { class: "modal-corpo" }, corpo)
      )
    );

    document.body.appendChild(fundo);
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", aoEsc);

    const primeiro = fundo.querySelector("input, select, textarea, button:not(.modal-fechar)");
    if (primeiro) setTimeout(function () { primeiro.focus(); }, 30);

    return { fechar: fechar };
  }

  function confirmar(msg, aoConfirmar, rotuloSim) {
    const corpo = el("div", { class: "confirmar-caixa" },
      el("p", { text: msg }),
      el("div", { class: "modal-acoes" },
        el("button", { class: "btn-secundario", type: "button", text: "Não, voltar",
          onclick: function () { m.fechar(); } }),
        el("button", { class: "btn-perigo", type: "button", text: rotuloSim || "Sim, excluir",
          onclick: function () { m.fechar(); aoConfirmar(); } })
      )
    );
    const m = abrirModal("Tem certeza?", corpo, {});
    return m;
  }

  window.App = {
    sb: sb,
    configurado: configurado,
    abrirModal: abrirModal,
    confirmar: confirmar,
    config: cfg,
    el: el,
    limpar: limpar,
    toast: toast,
    fmtData: fmtData,
    fmtHora: fmtHora,
    fmtDataHora: fmtDataHora,
    DIAS_CURTO: DIAS_CURTO,
    DIAS_LONGO: DIAS_LONGO,
    MESES: MESES,
    chaveDia: chaveDia,
    hoje: hoje,
    somaDias: somaDias,
    rotuloDia: rotuloDia,
    validarEmail: validarEmail,
    soDigitos: soDigitos,
    normalizarTelefone: normalizarTelefone,
    msgErro: msgErro,
    gerarSlots: gerarSlots,
    semConexao: semConexao
  };
})();
