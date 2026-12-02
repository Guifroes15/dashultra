"use client";

import { useActionState } from "react";
import { trocarSenha } from "./acoes";

export default function FormSenha() {
  const [erro, acao, enviando] = useActionState(trocarSenha, null);
  return (
    <form action={acao} className="auth-form">
      <label>
        Nova senha
        <input name="senha" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label>
        Repita a nova senha
        <input name="confirma" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {erro && <p className="auth-erro">{erro}</p>}
      <button className="btn" disabled={enviando}>{enviando ? "Salvando…" : "Salvar e entrar"}</button>
    </form>
  );
}
