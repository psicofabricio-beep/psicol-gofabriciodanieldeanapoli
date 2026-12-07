/* ==========================================================================
   dados.js — Exportação e importação de dados em .csv (multi-pacientes)
   UTF-8 com BOM (abre no Excel), aceita "," e ";", proteção anti-fórmula.
   ========================================================================== */

window.DadosUI = (function () {
  const el = App.el, limpar = App.limpar;
  let raiz = null;

  /* ============================= EXPORTAR ============================== */
  async function exportarPacientes() {
    const { data, error } = await App.sb.from("pacientes")
      .select("nome, telefone, email, nascimento, status, observacoes")
      .order("nome");
    if (error) { App.toast(App.msgErro(error), "erro"); return; }

    const linhas = (data || []).map(function (p) {
      return [p.nome, p.telefone || "", p.email || "",
              p.nascimento ? App.fmtData(p.nascimento) : "",
              p.status, p.observacoes || ""];
    });
    CSV.baixar("pacientes-" + App.chaveDia(new Date()) + ".csv",
      CSV.constroi(["nome", "telefone", "email", "nascimento", "status", "observacoes"], linhas));
    App.toast(linhas.length + " paciente(s) exportado(s).");
  }

  async function exportarAgendamentos() {
    const { data, error } = await App.sb.from("agendamentos")
      .select("data_hora, duracao_min, tipo, status, paciente_nome, paciente_contato, notas, paciente:pacientes(nome)")
      .order("data_hora");
    if (error) { App.toast(App.msgErro(error), "erro"); return; }

    const linhas = (data || []).map(function (a) {
      const d = new Date(a.data_hora);
      const dois = function (n) { return String(n).padStart(2, "0"); };
      return [
        dois(d.getDate()) + "/" + dois(d.getMonth() + 1) + "/" + d.getFullYear(),
        dois(d.getHours()) + ":" + dois(d.getMinutes()),
        (a.paciente && a.paciente.nome) || a.paciente_nome || "",
        a.paciente_contato || "",
        a.tipo,
        a.status,
        a.notas || ""
      ];
    });
    CSV.baixar("agendamentos-" + App.chaveDia(new Date()) + ".csv",
      CSV.constroi(["data", "hora", "paciente", "contato", "tipo", "status", "notas"], linhas));
    App.toast(linhas.length + " agendamento(s) exportado(s).");
  }

  /* ============================= IMPORTAR ============================== */
  function cabecalhoDe(linha, aliases) {
    /* devolve o índice da coluna cujo cabeçalho casa com algum alias */
    const norm = function (s) {
      return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    };
    for (let i = 0; i < linha.length; i++) {
      const h = norm(linha[i]);
      if (aliases.indexOf(h) >= 0) return i;
    }
    return -1;
  }

  function painelImportacao(tipo) {
    const ehPacientes = tipo === "pacientes";
    const aliases = ehPacientes
      ? ["nome", "paciente", "name", "telefone", "celular", "phone", "email", "e-mail",
         "nascimento", "nasc", "data de nascimento", "status", "situacao", "observacoes", "obs", "notas"]
      : ["data", "date", "hora", "horario", "paciente", "nome", "contato", "telefone",
         "tipo", "status", "situacao", "notas", "observacoes", "obs"];

    const inpArquivo = el("input", { type: "file", accept: ".csv,text/csv", class: "arquivo-csv" });
    const inpTexto = el("textarea", { rows: "4",
      placeholder: "…ou cole o conteúdo do CSV aqui" });
    const areaResultado = el("div", { class: "resultado-import" });
    let linhasParseadas = null;
    let analise = null;

    inpArquivo.addEventListener("change", function () {
      const f = inpArquivo.files && inpArquivo.files[0];
      if (!f) return;
      const leitor = new FileReader();
      leitor.onload = function () { inpTexto.value = String(leitor.result || ""); analisar(); };
      leitor.readAsText(f, "utf-8");
    });

    function analisar() {
      limpar(areaResultado);
      linhasParseadas = CSV.parse(inpTexto.value);
      if (!linhasParseadas.length) {
        areaResultado.appendChild(el("p", { class: "erro-inline", text: "Nada encontrado no arquivo." }));
        analise = null;
        return;
      }

      const cab = linhasParseadas[0];
      const idx = {};
      const faltando = [];
      const exigidos = ehPacientes ? ["nome"] : ["data", "hora", "paciente"];
      exigidos.forEach(function (al) {
        const i = cabecalhoDe(cab, [al]);
        if (i < 0) faltando.push(al);
        else idx[al] = i;
      });
      ["telefone", "email", "nascimento", "status", "observacoes", "contato", "tipo", "notas"]
        .forEach(function (al) { const i = cabecalhoDe(cab, [al]); if (i >= 0) idx[al] = i; });

      if (faltando.length) {
        areaResultado.appendChild(el("p", { class: "erro-inline",
          text: "Colunas obrigatórias não encontradas: " + faltando.join(", ") +
                ". Baixe o modelo para conferir o formato." }));
        analise = null;
        return;
      }

      const corpo = [];
      const erros = [];
      for (let r = 1; r < linhasParseadas.length; r++) {
        const l = linhasParseadas[r];
        const g = function (chave) {
          return idx[chave] === undefined ? "" : CSV.desescaparFormula(l[idx[chave]] || "").trim();
        };
        if (ehPacientes) {
          const nome = g("nome");
          if (!nome) { erros.push("Linha " + (r + 1) + ": sem nome."); continue; }
          corpo.push({
            nome: nome,
            telefone: g("telefone") || null,
            email: g("email") || null,
            nascimento: normalizarData(g("nascimento")),
            status: /inativ/i.test(g("status")) ? "inativo" : "ativo",
            observacoes: g("observacoes") || null
          });
        } else {
          const dt = juntarDataHora(g("data"), g("hora"));
          if (!dt) { erros.push("Linha " + (r + 1) + ": data ou hora inválida."); continue; }
          const tipoVal = /online/i.test(g("tipo")) ? "online" : "presencial";
          const st = normalizarStatus(g("status"));
          corpo.push({
            data_hora: dt.toISOString(),
            paciente_nome: g("paciente"),
            paciente_contato: g("contato") || null,
            tipo: tipoVal,
            status: st,
            notas: g("notas") || null,
            _contato: g("contato") || null
          });
        }
      }

      analise = { corpo: corpo, erros: erros };
      mostrarAnalise();
    }

    function mostrarAnalise() {
      limpar(areaResultado);
      const total = linhasParseadas.length - 1;
      areaResultado.appendChild(el("p", { class: "resumo-import" },
        el("strong", { text: total + " linha(s) no arquivo. " }),
        el("span", { text: analise.corpo.length + " pronta(s) para importar" +
          (analise.erros.length ? ", " + analise.erros.length + " com problema." : ".") })));

      if (analise.erros.length) {
        const detalhe = el("details", {}, el("summary", { text: "Ver problemas" }));
        analise.erros.slice(0, 30).forEach(function (e) {
          detalhe.appendChild(el("p", { class: "erro-inline", text: e }));
        });
        areaResultado.appendChild(detalhe);
      }

      /* Prévia das 5 primeiras linhas */
      if (analise.corpo.length) {
        const cab = Object.keys(analise.corpo[0]).filter(function (k) { return k[0] !== "_"; });
        const tabela = el("table", { class: "tabela-preview" },
          el("thead", {}, el("tr", {}, cab.map(function (c) { return el("th", { text: c }); }))),
          el("tbody", {}, analise.corpo.slice(0, 5).map(function (item) {
            return el("tr", {}, cab.map(function (c) {
              return el("td", { text: item[c] === null || item[c] === undefined ? "—" : String(item[c]) });
            }));
          })));
        areaResultado.appendChild(el("div", { class: "area-preview" }, tabela));
      }

      const btnImportar = el("button", { class: "btn-primario", type: "button",
        text: "Importar " + analise.corpo.length + " registro(s)",
        onclick: function () { importar(btnImportar); } });
      areaResultado.appendChild(el("div", { class: "modal-acoes" },
        el("button", { class: "btn-secundario", type: "button", text: "Limpar",
          onclick: function () { inpTexto.value = ""; limpar(areaResultado); linhasParseadas = null; analise = null; } }),
        btnImportar));
    }

    async function importar(btn) {
      if (!analise || !analise.corpo.length) return;
      btn.disabled = true;
      btn.textContent = "Importando…";
      try {
        const user = await Auth.usuario();
        let importados = 0, pulados = 0, falhas = 0;

        if (ehPacientes) {
          /* Evita duplicar: pula quem já existe com o mesmo nome */
          const existentes = await App.sb.from("pacientes").select("nome");
          if (existentes.error) throw existentes.error;
          const chaves = {};
          (existentes.data || []).forEach(function (p) {
            chaves[p.nome.toLowerCase().trim()] = true;
          });

          const novos = [];
          analise.corpo.forEach(function (p) {
            if (chaves[p.nome.toLowerCase().trim()]) { pulados++; return; }
            chaves[p.nome.toLowerCase().trim()] = true;
            p.profissional_id = user.id;
            novos.push(p);
          });

          for (let i = 0; i < novos.length; i += 100) {
            const fatia = novos.slice(i, i + 100);
            const r = await App.sb.from("pacientes").insert(fatia).select("id");
            if (r.error) { falhas += fatia.length; }
            else importados += (r.data || []).length;
          }
        } else {
          /* Agendamentos: vincula ao paciente pelo nome (cria se faltar) */
          const pacientes = await App.sb.from("pacientes").select("id, nome");
          if (pacientes.error) throw pacientes.error;
          const porNome = {};
          (pacientes.data || []).forEach(function (p) {
            porNome[p.nome.toLowerCase().trim()] = p.id;
          });

          const linhas = [];
          for (let k = 0; k < analise.corpo.length; k++) {
            const a = analise.corpo[k];
            const chave = String(a.paciente_nome || "").toLowerCase().trim();
            let pid = porNome[chave] || null;
            if (!pid && chave) {
              const criado = await App.sb.from("pacientes")
                .insert({ profissional_id: user.id, nome: a.paciente_nome,
                          telefone: a._contato || null, status: "ativo" })
                .select("id");
              if (!criado.error && criado.data && criado.data[0]) {
                pid = criado.data[0].id;
                porNome[chave] = pid;
              }
            }
            linhas.push({
              profissional_id: user.id,
              data_hora: a.data_hora,
              duracao_min: Number(App.config.DURACAO_PADRAO) || 60,
              tipo: a.tipo,
              status: a.status,
              origem: "painel",
              paciente_id: pid,
              paciente_nome: a.paciente_nome || null,
              paciente_contato: a.paciente_contato || null,
              notas: a.notas || null
            });
          }

          for (let i = 0; i < linhas.length; i += 50) {
            const fatia = linhas.slice(i, i + 50);
            const r = await App.sb.from("agendamentos")
              .upsert(fatia, { onConflict: "profissional_id,data_hora", ignoreDuplicates: true })
              .select("id");
            if (r.error) falhas += fatia.length;
            else importados += (r.data || []).length;
          }
        }

        const partes = [importados + " importado(s)"];
        if (pulados) partes.push(pulados + " já existente(s), pulado(s)");
        if (falhas) partes.push(falhas + " falha(s)");
        App.toast(partes.join(" · "));
        linhasParseadas = null; analise = null;
        inpTexto.value = "";
        limpar(areaResultado);
      } catch (e) {
        App.toast(App.msgErro(e), "erro");
      } finally {
        btn.disabled = false;
        btn.textContent = "Importar novamente";
      }
    }

    return el("div", { class: "painel-importacao" },
      el("h3", { text: ehPacientes ? "Importar pacientes" : "Importar agendamentos" }),
      el("p", { class: "dica", text: ehPacientes
        ? "Pacientes já cadastrados com o mesmo nome são pulados — pode importar duas vezes sem duplicar."
        : "Horários já ocupados são ignorados — o banco não permite duplicar." }),
      el("div", { class: "linha-import" },
        el("label", { class: "btn-secundario rotulo-arquivo" },
          el("span", { text: "Escolher arquivo .csv" }), inpArquivo),
        el("button", { class: "btn-secundario", type: "button", text: "Baixar modelo",
          onclick: function () {
            ehPacientes ? CSV.baixarModeloPacientes() : CSV.baixarModeloAgendamentos();
          } })),
      inpTexto,
      el("div", { class: "acoes-secao" },
        el("button", { class: "btn-primario", type: "button", text: "Analisar conteúdo",
          onclick: analisar })),
      areaResultado
    );
  }

  /* ------------------------------ Conversores ---------------------------- */
  function normalizarData(v) {
    if (!v) return null;
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v.trim());
    if (br) return br[3] + "-" + br[1] + "-" + br[2];
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
    if (iso) return v.trim();
    const dt = new Date(v);
    if (!isNaN(dt.getTime())) return App.chaveDia(dt);
    return null;
  }

  function juntarDataHora(data, hora) {
    if (!data || !hora) return null;
    const d = normalizarData(data);
    if (!d) return null;
    const h = /^(\d{1,2}):(\d{2})/.exec(hora.trim());
    if (!h) return null;
    const dt = new Date(d + "T" + String(h[1]).padStart(2, "0") + ":" + h[2] + ":00");
    return isNaN(dt.getTime()) ? null : dt;
  }

  function normalizarStatus(v) {
    const s = String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (s.indexOf("confirm") >= 0) return "confirmado";
    if (s.indexOf("cancel") >= 0) return "cancelado";
    if (s.indexOf("conclu") >= 0 || s.indexOf("realiz") >= 0) return "concluido";
    return "solicitado";
  }

  /* =============================== INÍCIO ============================== */
  async function init(container) {
    raiz = container;
    limpar(raiz);

    if (!App.configurado) {
      App.semConexao(function (n) { raiz.appendChild(n); });
      return;
    }

    raiz.appendChild(el("div", { class: "cabecalho-secao" },
      el("h1", { text: "Dados" }),
      el("p", { text: "Exporte tudo em .csv (abre no Excel) ou importe listas de outros sistemas." })
    ));

    raiz.appendChild(el("section", { class: "painel-secao" },
      el("h2", { text: "Exportar" }),
      el("div", { class: "cards-export" },
        el("div", { class: "card-export" },
          el("h3", { text: "Pacientes" }),
          el("p", { text: "Nome, telefone, e-mail, nascimento, situação e observações." }),
          el("button", { class: "btn-primario", type: "button", text: "Baixar pacientes.csv",
            onclick: exportarPacientes })),
        el("div", { class: "card-export" },
          el("h3", { text: "Agendamentos" }),
          el("p", { text: "Data, hora, paciente, tipo, status e notas." }),
          el("button", { class: "btn-primario", type: "button", text: "Baixar agendamentos.csv",
            onclick: exportarAgendamentos }))
      )));

    raiz.appendChild(el("section", { class: "painel-secao" },
      el("h2", { text: "Importar" }),
      painelImportacao("pacientes"),
      painelImportacao("agendamentos")
    ));
  }

  function parar() { raiz = null; }

  return { init: init, parar: parar };
})();
