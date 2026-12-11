import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Pushberichten op dit apparaat aan- of uitzetten (voor nu: bij een nieuw testgezin).
// Op een iPhone werkt dit alleen als admin via "Zet op beginscherm" is geïnstalleerd (iOS 16.4 of nieuwer).

const b64 = (s: string) => {
  const p = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const kan = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const geinstalleerd = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

async function registratie() {
  return navigator.serviceWorker.register("/sw.js");
}

export default function Pushberichten() {
  const [aan, setAan] = useState<boolean | null>(null);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!kan()) return setAan(false);
    registratie().then((r) => r.pushManager.getSubscription()).then((s) => setAan(!!s)).catch(() => setAan(false));
  }, []);

  const zetAan = async () => {
    setBezig(true); setErr(""); setMelding("");
    try {
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Je hebt meldingen niet toegestaan. Zet ze aan in de instellingen van je browser of telefoon.");
      const { data, error } = await supabase.functions.invoke("testgezin-melding", { body: { actie: "sleutel" } });
      if (error || !data?.publiek) throw error ?? new Error("Geen pushsleutel ontvangen.");
      const reg = await registratie();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ??
        await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data.publiek) });
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const apparaat = isIos() ? "iPhone/iPad" : /android/i.test(navigator.userAgent) ? "Android" : "Computer";
      const { error: e2 } = await supabase.rpc("admin_push_aanmelden", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_apparaat: apparaat });
      if (e2) throw e2;
      setAan(true);
      setMelding("Pushberichten staan aan op dit apparaat.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : errText(e as { message: string }));
    }
    setBezig(false);
  };

  const zetUit = async () => {
    setBezig(true); setErr(""); setMelding("");
    const reg = await registratie();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await supabase.rpc("admin_push_afmelden", { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
    setAan(false); setBezig(false);
    setMelding("Pushberichten staan uit op dit apparaat.");
  };

  const test = async () => {
    setBezig(true); setErr(""); setMelding("");
    const { data, error } = await supabase.functions.invoke("testgezin-melding", { body: { actie: "test" } });
    if (error) setErr(errText(error));
    else setMelding(data?.verstuurd ? "Testbericht verstuurd. Je ziet het zo verschijnen." : "Er is geen apparaat gevonden. Zet pushberichten eerst aan.");
    setBezig(false);
  };

  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>🔔 Pushbericht bij een nieuw testgezin</h3>
      {!kan() && isIos() && !geinstalleerd() ? (
        <p className="muted">Op een iPhone werkt dit alleen vanaf het beginscherm: tik in Safari op Delen en kies "Zet op beginscherm".
          Open beheer daarna via het nieuwe icoon en zet pushberichten hier aan.</p>
      ) : !kan() ? (
        <p className="muted">Deze browser ondersteunt geen pushberichten.</p>
      ) : (
        <>
          <p className="muted">Krijg op dit apparaat een melding zodra een gezin zich aanmeldt via nestmundo.com/testgezin. Zet het aan op elk apparaat waarop je het wilt.</p>
          <div className="row">
            {aan ? <button className="secondary" disabled={bezig} onClick={zetUit}>Zet uit op dit apparaat</button>
                 : <button disabled={bezig || aan === null} onClick={zetAan}>Zet aan op dit apparaat</button>}
            {aan && <button className="secondary" disabled={bezig} onClick={test}>Stuur een testbericht</button>}
          </div>
        </>
      )}
      {melding && <p style={{ marginBottom: 0 }}>{melding}</p>}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
