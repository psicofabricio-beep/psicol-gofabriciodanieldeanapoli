/* ==========================================================================
   auth.js — Login, cadastro e perfil do profissional (Supabase Auth)
   ========================================================================== */

window.Auth = {

  async sessao() {
    if (!App.sb) return null;
    const { data } = await App.sb.auth.getSession();
    return data.session || null;
  },

  aoMudar(cb) {
    if (!App.sb) return function () {};
    const { data } = App.sb.auth.onAuthStateChange(function (evento, sessao) {
      cb(evento, sessao);
    });
    return function () { if (data.subscription) data.subscription.unsubscribe(); };
  },

  async entrar(email, senha) {
    const { data, error } = await App.sb.auth.signInWithPassword({
      email: String(email).trim().toLowerCase(),
      password: senha
    });
    if (error) throw error;
    return data;
  },

  async criarConta(nome, email, senha) {
    const { data, error } = await App.sb.auth.signUp({
      email: String(email).trim().toLowerCase(),
      password: senha,
      options: { data: { nome: nome } }
    });
    if (error) throw error;
    return data;
  },

  async sair() {
    if (App.sb) await App.sb.auth.signOut();
  },

  async usuario() {
    const { data } = await App.sb.auth.getUser();
    return data.user || null;
  },

  /* ------------------------------ Perfil --------------------------------- */
  async carregarPerfil() {
    const user = await this.usuario();
    if (!user) return null;
    const { data, error } = await App.sb
      .from("profissionais")
      .select("id, nome, crp, telefone, email")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    return data || { id: user.id, nome: "", crp: "", telefone: "", email: user.email };
  },

  async salvarPerfil(campos) {
    const user = await this.usuario();
    if (!user) throw new Error("Sessão expirada. Entre novamente.");
    const { error } = await App.sb
      .from("profissionais")
      .update(campos)
      .eq("id", user.id);
    if (error) throw error;
  },

  async trocarSenha(senha) {
    const { error } = await App.sb.auth.updateUser({ password: senha });
    if (error) throw error;
  },

  /* Preferências do painel (widgets) guardadas na conta → sincroniza
     entre dispositivos automaticamente. */
  async carregarPreferencias() {
    const user = await this.usuario();
    if (!user) return {};
    return (user.user_metadata && user.user_metadata.painel) || {};
  },

  async salvarPreferencias(painel) {
    const { error } = await App.sb.auth.updateUser({ data: { painel: painel } });
    if (error) throw error;
  }
};
