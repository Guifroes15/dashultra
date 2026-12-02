"use client";

import { useActionState, useEffect } from "react";
import { trocarSenha } from "./acoes";

export default function FormSenha() {
  const [resposta, acao, enviando] = useActionState(trocarSenha, null);
  const ok = resposta === "OK";

  // recarrega de verdade (sem reaproveitar página guardada no navegador)
  useEffect(() => {
    if (ok) window.location.replace("/");
  }, [ok]);

  return (
    <form action={acao} className="auth-form">
      <label>
        Nova senha
        <input name="senha" type="password" autoComplete="new-password" minLength={8} required disabled={ok} />
      </label>
      <label>
        Repita a nova senha
        <input name="confirma" type="password" autoComplete="new-password" minLength={8} required disabled={ok} />
      </label>
      {resposta && !ok && <p className="auth-erro">{resposta}</p>}
      {ok && <p className="ok-msg">Senha salva! Abrindo o painel…</p>}
      <button className="btn" disabled={enviando || ok}>{enviando ? "Salvando…" : "Salvar e entrar"}</button>
    </form>
  );
}
