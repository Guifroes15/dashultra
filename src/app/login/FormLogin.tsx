"use client";

import { useActionState, useEffect } from "react";
import { entrar } from "./acoes";

export default function FormLogin() {
  const [resposta, acao, enviando] = useActionState(entrar, null);
  const ok = resposta === "OK";
  const erro = ok ? null : resposta;
  // navegação completa: o painel abre sempre com os dados da sessão nova
  useEffect(() => {
    if (ok) window.location.replace("/");
  }, [ok]);
  return (
    <form action={acao} className="auth-form">
      <label>
        E-mail
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Senha
        <input name="senha" type="password" autoComplete="current-password" required />
      </label>
      {erro && <p className="auth-erro">{erro}</p>}
      <button className="btn" disabled={enviando || ok}>{enviando || ok ? "Entrando…" : "Entrar"}</button>
      <p className="auth-dica">Esqueceu a senha ou ainda não tem acesso? Fale com o administrador do painel.</p>
    </form>
  );
}
