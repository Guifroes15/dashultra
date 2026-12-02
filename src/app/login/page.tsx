import FormLogin from "./FormLogin";

export default function LoginPage() {
  return (
    <main className="auth">
      <section className="auth-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/ultra-logo-branco.png" alt="Grupo Ultra Engenharia" className="auth-logo" />
        <p className="side-sub"><i />Gestão de frota</p>
        <h1>Entrar</h1>
        <FormLogin />
      </section>
    </main>
  );
}
