import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Tweede inlogstap met een authenticator-app (Google Authenticator, Microsoft Authenticator, 1Password …).
export default function Mfa({ onDone }: { onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return setErr(errText(error));
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      // Oude, niet afgemaakte koppelingen opruimen en een nieuwe starten.
      for (const f of data.all.filter((f) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: en, error: enErr } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Nestmundo beheer" });
      if (enErr) return setErr(errText(enErr));
      setFactorId(en.id); setQr(en.totp.qr_code); setSecret(en.totp.secret);
    })();
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setErr("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) return setErr("Code klopt niet. Probeer de nieuwste code uit je app.");
    onDone();
  }

  return (
    <div className="wrap" style={{ maxWidth: 460 }}>
      <form className="card" onSubmit={verify} style={{ marginTop: "2rem" }}>
        <h1>Tweede stap</h1>
        {qr ? <>
          <p>Scan deze QR-code met een authenticator-app op je telefoon. Dit doe je één keer.</p>
          <div className="qr"><img src={qr} alt="QR-code" width={200} height={200} /></div>
          <p className="muted" style={{ wordBreak: "break-all" }}>Lukt scannen niet? Vul deze code in: {secret}</p>
        </> : <p>Vul de code van 6 cijfers uit je authenticator-app in.</p>}
        <label htmlFor="c">Code</label>
        <input id="c" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
        {err && <div className="error">{err}</div>}
        <button style={{ marginTop: "1rem" }} disabled={code.trim().length !== 6}>Bevestigen</button>
      </form>
    </div>
  );
}
