import { useState } from "react";
import { errText, supabase } from "./supabase";
import { useTeksten } from "./teksten";

// Eerste keer inloggen met een tijdelijk wachtwoord (taalcontroleur): eerst een eigen wachtwoord kiezen.
// Teksten uit de taalpakketten (ui.taalcontrole.wachtwoord_*), in de taal van de controleur.
const P = "ui.taalcontrole.";

export default function WachtwoordKiezen({ taal, onDone }: { taal: string; onDone: () => void }) {
  const t = useTeksten(taal);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 10) return setErr(t(P + "wachtwoord_kort"));
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw, data: { wachtwoord_wijzigen: false } });
    setBusy(false);
    if (error) return setErr(errText(error));
    onDone();
  }
  return (
    <div className="wrap" style={{ maxWidth: 420 }}>
      <form className="card" onSubmit={submit} style={{ marginTop: "2rem" }}>
        <h1>{t(P + "wachtwoord_titel")}</h1>
        <p className="muted">{t(P + "wachtwoord_uitleg")}</p>
        <label htmlFor="nw">{t(P + "wachtwoord_nieuw")}</label>
        <input id="nw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={10} />
        {err && <div className="error">{err}</div>}
        <button style={{ marginTop: "1rem" }} disabled={busy}>{t(P + "wachtwoord_opslaan")}</button>
      </form>
    </div>
  );
}
