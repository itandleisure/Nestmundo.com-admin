import { useState } from "react";
import { errText, supabase } from "./supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setErr(/Invalid login/i.test(error.message) ? "E-mailadres of wachtwoord klopt niet." : errText(error));
  }
  return (
    <div className="wrap" style={{ maxWidth: 420 }}>
      <form className="card" onSubmit={submit} style={{ marginTop: "2rem" }}>
        <h1>Inloggen</h1>
        <p className="muted">Alleen voor beheerders van Nestmundo. Je hebt ook een code uit je authenticator-app nodig.</p>
        <label htmlFor="e">E-mailadres</label>
        <input id="e" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="p">Wachtwoord</label>
        <input id="p" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
        {err && <div className="error">{err}</div>}
        <button style={{ marginTop: "1rem" }} disabled={busy}>Inloggen</button>
      </form>
    </div>
  );
}
