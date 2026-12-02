"use client";

import { useActionState } from "react";
import { entrar } from "./acoes";

export default function FormLogin() {
  const [erro, acao, enviando] = useActionState(entrar, null);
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
      <button className="btn" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      <p className="auth-dica">Esqueceu a senha ou ainda não tem acesso? Fale com o administrador do painel.</p>
    </form>
  );
}
