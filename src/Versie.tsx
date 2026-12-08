import { useEffect, useState } from "react";
import { BEHEER_VERSIE } from "./version";

// Vraagt het nieuwste versienummer op (zonder cache).
async function nieuwste(): Promise<number | null> {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { versie?: number };
    return typeof j.versie === "number" ? j.versie : null;
  } catch {
    return null;
  }
}

// Herladen via ?v=<nummer>, zodat de browser niet de oude pagina uit zijn geheugen pakt.
function laad(v: number) {
  const u = new URL(location.href);
  u.searchParams.set("v", String(v));
  location.replace(u.toString());
}

// Onderaan: "Nestmundo beheer · versie N · Zoek naar updates". Kijkt ook vanzelf bij openen en terugkomen.
export default function Versie() {
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  const [nieuw, setNieuw] = useState<number | null>(null);

  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.has("v")) { u.searchParams.delete("v"); history.replaceState(history.state, "", u.toString()); }
    let laatst = 0;
    const kijk = async () => {
      if (Date.now() - laatst < 10 * 60_000) return;
      laatst = Date.now();
      const v = await nieuwste();
      if (v != null && v > BEHEER_VERSIE) setNieuw(v);
    };
    kijk();
    const zicht = () => { if (document.visibilityState === "visible") kijk(); };
    document.addEventListener("visibilitychange", zicht);
    return () => document.removeEventListener("visibilitychange", zicht);
  }, []);

  async function zoek() {
    setBezig(true); setMelding("");
    const v = await nieuwste();
    setBezig(false);
    if (v == null) return setMelding("Geen verbinding. Probeer het straks nog eens.");
    if (v > BEHEER_VERSIE) return laad(v);
    setMelding("Je hebt de nieuwste versie.");
  }

  return (
    <>
      {nieuw != null && (
        <div className="versie-nieuw" role="status">
          Er is een nieuwe versie van Beheer ({nieuw}).
          <button onClick={() => laad(nieuw)}>Nu bijwerken</button>
        </div>
      )}
      <p className="muted" style={{ textAlign: "center", fontSize: ".85rem", margin: nieuw != null ? "2rem 0 9rem" : "2rem 0 1.5rem" }}>
        Nestmundo beheer · versie {BEHEER_VERSIE} ·{" "}
        <button className="link" onClick={zoek} disabled={bezig}>{bezig ? "Even kijken…" : "Zoek naar updates"}</button>
        {melding && <><br />{melding}</>}
      </p>
    </>
  );
}
