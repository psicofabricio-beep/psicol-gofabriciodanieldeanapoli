/* ==========================================================================
   csv.js — Exportar e importar dados no formato .csv
   • Codificação UTF-8 com BOM (acentos abrem certinho no Excel)
   • Aceita delimitador "," ou ";" (padrão do Excel em português)
   • Proteção contra fórmulas maliciosas (CSV injection) na exportação
   ========================================================================== */

window.CSV = {

  /* ------------------------- Detecção de delimitador ---------------------- */
  detectarDelimitador(texto) {
    const primeira = String(texto || "").split(/\r?\n/)[0] || "";
    let melhor = ",";
    let melhorQtd = -1;
    [";", ",", "\t"].forEach(function (sep) {
      let dentro = false, qtd = 0;
      for (let i = 0; i < primeira.length; i++) {
        const c = primeira[i];
        if (c === '"') { if (dentro && primeira[i + 1] === '"') i++; else dentro = !dentro; }
        else if (c === sep && !dentro) qtd++;
      }
      if (qtd > melhorQtd) { melhorQtd = qtd; melhor = sep; }
    });
    return melhorQtd > 0 ? melhor : ",";
  },

  /* ------------------------------- Parser --------------------------------- */
  /* RFC 4180: campos entre aspas, "" para aspas literais, CRLF ou LF */
  parse(texto) {
    let t = String(texto || "").replace(/^\uFEFF/, "");
    if (/^sep=/i.test(t.trim().split(/\r?\n/)[0] || "")) {
      t = t.split(/\r?\n/).slice(1).join("\n");
    }
    const sep = this.detectarDelimitador(t);
    const linhas = [];
    let campo = "";
    let linha = [];
    let dentroAspas = false;

    for (let i = 0; i < t.length; i++) {
      const c = t[i];

      if (dentroAspas) {
        if (c === '"') {
          if (t[i + 1] === '"') { campo += '"'; i++; }
          else dentroAspas = false;
        } else campo += c;
        continue;
      }

      if (c === '"' && campo === "") { dentroAspas = true; }
      else if (c === sep) { linha.push(campo); campo = ""; }
      else if (c === "\n") { linha.push(campo); linhas.push(linha); linha = []; campo = ""; }
      else if (c === "\r") { /* ignora; \n fecha a linha */ }
      else campo += c;
    }
    if (campo !== "" || linha.length > 0) { linha.push(campo); linhas.push(linha); }
    return linhas.filter(function (l) { return l.some(function (c) { return String(c).trim() !== ""; }); });
  },

  /* --------------------------- Proteção de fórmula ------------------------ */
  escaparFormula(valor) {
    const s = String(valor === null || valor === undefined ? "" : valor);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  },

  /* Desfaz a proteção na importação (para o dado voltar ao banco igual) */
  desescaparFormula(valor) {
    const s = String(valor === null || valor === undefined ? "" : valor);
    return /^'[=+\-@]/.test(s) ? s.slice(1) : s;
  },

  /* ------------------------------ Montagem -------------------------------- */
  constroi(cabecalhos, linhas) {
    const aspas = function (v) {
      const s = this.escaparFormula(v);
      return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }.bind(this);

    const partes = [cabecalhos.map(aspas).join(",")];
    linhas.forEach(function (l) { partes.push(l.map(aspas).join(",")); });
    return "\uFEFF" + partes.join("\r\n") + "\r\n";
  },

  /* ------------------------------ Download -------------------------------- */
  baixar(nomeArquivo, conteudo) {
    const blob = new Blob([conteudo], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  },

  /* ------------------------------- Modelos -------------------------------- */
  MODELO_PACIENTES: ["nome", "telefone", "email", "nascimento", "status", "observacoes"],
  MODELO_AGENDAMENTOS: ["data", "hora", "paciente", "contato", "tipo", "status", "notas"],

  baixarModeloPacientes() {
    this.baixar("modelo-pacientes.csv",
      this.constroi(this.MODELO_PACIENTES, [
        ["Maria da Silva", "(11) 99999-0001", "maria@email.com", "1990-05-20", "ativo", "Retorno mensal"],
        ["João Oliveira", "(11) 98888-0002", "", "1985-11-02", "ativo", ""]
      ]));
  },

  baixarModeloAgendamentos() {
    this.baixar("modelo-agendamentos.csv",
      this.constroi(this.MODELO_AGENDAMENTOS, [
        ["31/12/2026", "09:00", "Maria da Silva", "(11) 99999-0001", "presencial", "confirmado", ""]
      ]));
  }
};
