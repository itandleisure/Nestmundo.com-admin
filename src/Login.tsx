import { useState } from "react";
import { errText, ONTHOUD_DAGEN, supabase, zetOnthouden } from "./supabase";
import { ROBOT_WACHT, useRobotcheck } from "./Robotcheck";

export default function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [onthoud, setOnthoud] = useState(false);
  const rc = useRobotcheck();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!rc.token) return setErr(ROBOT_WACHT);
    setBusy(true);
    zetOnthouden(onthoud);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw, options: { captchaToken: rc.token } });
    rc.reset();
    setBusy(false);
    if (error) setErr(/Invalid login/i.test(error.message) ? "E-mailadres of wachtwoord klopt niet." : /captcha/i.test(error.message) ? "De robotcheck is verlopen of mislukt. Probeer het nog eens." : errText(error));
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
        <label className="row" style={{ gap: ".5rem", alignItems: "center", marginTop: ".75rem", fontWeight: "normal" }}>
          <input type="checkbox" checked={onthoud} onChange={(e) => setOnthoud(e.target.checked)} style={{ width: "auto" }} />
          Onthoud deze computer ({ONTHOUD_DAGEN} dagen)
        </label>
        <p className="muted" style={{ fontSize: ".85rem", margin: ".25rem 0 0" }}>Alleen op je eigen computer of telefoon. Dan heb je de code hier maar één keer per {ONTHOUD_DAGEN} dagen nodig.</p>
        {rc.element}
        {err && <div className="error">{err}</div>}
        <button style={{ marginTop: "1rem" }} disabled={busy}>Inloggen</button>
      </form>
    </div>
  );
}
