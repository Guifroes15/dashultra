"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Papel } from "@/lib/auth";
import { registrarAgora } from "@/app/acoes";
import { liberarAcesso, mudarPapel, novaSenha, removerAcesso, type RespostaUsuario } from "./acoes";

export type LinhaUsuario = {
  id: string; email: string; nome: string; papel: Papel; pendente: boolean; ultimoAcesso: string | null; souEu: boolean;
};
export type LinhaAlteracao = { id: number; em: string; email: string; placa: string; campos: string[] };

const NOME: Record<Papel, string> = { admin: "Administrador", editor: "Editor", leitor: "Leitor" };
const DESCR: Record<Papel, string> = {
  admin: "vê tudo, edita e libera acessos",
  editor: "vê tudo e atualiza veículos pelo sistema",
  leitor: "só visualiza o painel",
};
const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "nunca";

export default function Usuarios({ linhas, alteracoes }: { linhas: LinhaUsuario[]; alteracoes: LinhaAlteracao[] }) {
  const router = useRouter();
  const [estado, acao, enviando] = useActionState(liberarAcesso, null);
  const [aviso, setAviso] = useState<RespostaUsuario | null>(null);
  const [pendente, iniciar] = useTransition();

  const executar = (fn: () => Promise<RespostaUsuario>, confirmar?: string) => {
    if (confirmar && !window.confirm(confirmar)) return;
    iniciar(async () => {
      setAviso(await fn());
      router.refresh();
    });
  };

  const credencial = (r: RespostaUsuario | null) => (r?.ok && r.senha ? r : null);
  const nova = credencial(estado) ?? credencial(aviso);

  return (
    <div className="users">
      <div className="users-head">
        <div>
          <p className="date">Administração</p>
          <h1>Usuários e acessos</h1>
        </div>
        <button className="btn ghost" disabled={pendente} onClick={() => executar(registrarAgora)}>
          Registrar foto do dia agora
        </button>
      </div>

      {nova && <Credencial email={nova.email ?? ""} senha={nova.senha!} />}
      {aviso && !aviso.ok && <div className="note bad">{aviso.erro}</div>}
      {aviso?.ok && aviso.mensagem && <div className="note">{aviso.mensagem}</div>}

      <section className="block">
        <h2>Liberar novo acesso</h2>
        <form action={acao} className="invite">
          <input className="field" name="nome" placeholder="Nome" aria-label="Nome" />
          <input className="field" name="email" type="email" placeholder="E-mail" aria-label="E-mail" required />
          <select className="field" name="papel" defaultValue="leitor" aria-label="Tipo de acesso">
            {(["leitor", "editor", "admin"] as Papel[]).map((p) => (
              <option key={p} value={p}>{NOME[p]}: {DESCR[p]}</option>
            ))}
          </select>
          <button className="btn" disabled={enviando}>{enviando ? "Liberando…" : "Liberar acesso"}</button>
        </form>
        {estado && !estado.ok && <p className="auth-erro">{estado.erro}</p>}
      </section>

      <section className="block">
        <h2>Quem tem acesso <span className="count">{linhas.length}</span></h2>
        <div className="scroll" style={{ marginTop: 16 }}>
          <table className="report stack">
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>Acesso</th>
                <th>Último acesso</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((u) => (
                <tr key={u.id} className="static">
                  <td data-l="Pessoa">
                    <b>{u.nome || u.email}</b>
                    {u.souEu && <span className="st st-disponivel" style={{ marginLeft: 8 }}>você</span>}
                    <br />
                    <span className="muted">{u.email}</span>
                  </td>
                  <td data-l="Acesso">
                    <select
                      className="field small"
                      value={u.papel}
                      disabled={pendente || u.souEu}
                      onChange={(e) => executar(() => mudarPapel(u.id, e.target.value as Papel))}
                      aria-label={`Acesso de ${u.email}`}
                    >
                      {(["admin", "editor", "leitor"] as Papel[]).map((p) => <option key={p} value={p}>{NOME[p]}</option>)}
                    </select>
                  </td>
                  <td data-l="Último acesso">
                    {u.pendente ? <span className="st st-sem-retorno">aguardando 1º acesso</span> : quando(u.ultimoAcesso)}
                  </td>
                  <td data-l="" className="actions">
                    <button className="link" disabled={pendente} onClick={() => executar(() => novaSenha(u.id), `Gerar nova senha provisória para ${u.email}?`)}>
                      Nova senha
                    </button>
                    {!u.souEu && (
                      <button className="link red" disabled={pendente} onClick={() => executar(() => removerAcesso(u.id), `Remover o acesso de ${u.email}?`)}>
                        Remover
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="block">
        <h2>Alterações feitas pelo sistema</h2>
        {alteracoes.length === 0 ? (
          <p className="empty">Nenhuma alteração ainda. Edições feitas direto na planilha não aparecem aqui.</p>
        ) : (
          <ul className="log">
            {alteracoes.map((a) => (
              <li key={a.id}>
                <span className="plate">{a.placa}</span>
                <span>{a.email} alterou <b>{a.campos.map((c) => c.toLowerCase()).join(", ")}</b></span>
                <span className="muted">{quando(a.em)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Credencial({ email, senha }: { email: string; senha: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Seu acesso ao painel de frota da Ultra foi liberado.\nEndereço: ${location.origin}\nE-mail: ${email}\nSenha provisória: ${senha}\nNo primeiro acesso você vai criar sua própria senha.`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <div className="cred">
      <p><b>Acesso pronto para {email}.</b> Copie a mensagem e envie para a pessoa (WhatsApp ou e-mail). A senha provisória não será mostrada de novo.</p>
      <pre>{texto}</pre>
      <button className="btn" onClick={copiar}>{copiado ? "Copiado ✓" : "Copiar mensagem"}</button>
    </div>
  );
}
