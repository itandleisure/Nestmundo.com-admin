import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";
import Pushberichten from "./Pushberichten";
import HulpGesprek from "./HulpGesprek";

// Aanmeldingen van de website: testgezinnen (nestmundo.com/testgezin/) en founder-gezinnen van de wachtlijst.
// Testgezinnen krijgen een status, zodat je ziet wie je al hebt gemaild of gesproken.

interface Testgezin {
  id: number; aangemeld_op: string; email: string; voornaam: string | null; fase: string | null; regio: string | null;
  leeftijden: string[]; zorg: string | null; gesprek: boolean; bron: string | null; status: Status; status_at: string | null;
  uitgenodigd_op?: string | null; heeft_account?: boolean; heeft_ingelogd?: boolean;
}
interface Founder {
  aangemeld_op: string; email: string; voornaam: string | null; verhuisplan: string | null; regio: string | null;
  kinderen: number | null; taal: string | null; bron: string | null;
}
type Status = "nieuw" | "gemaild" | "gesprek_gepland" | "testgezin" | "past_niet";

const STATUS: Record<Status, string> = {
  nieuw: "Nieuw", gemaild: "Gemaild", gesprek_gepland: "Gesprek gepland", testgezin: "Testgezin", past_niet: "Past niet",
};
const FASE: Record<string, string> = {
  "nog-in-nl": "Nog in Nederland", "korter-dan-1-jaar": "< 1 jaar in Spanje", "langer-dan-1-jaar": "> 1 jaar in Spanje", anders: "Anders",
};
const d = (s: string | null) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" }) : "–");

export async function telNieuweTestgezinnen(): Promise<number> {
  const { data, error } = await supabase.rpc("admin_website_aanmeldingen");
  if (error) throw error;
  return ((data?.testgezinnen as Testgezin[]) ?? []).filter((t) => t.status === "nieuw").length;
}

export default function Testgezinnen({ bijgewerkt }: { bijgewerkt?: (n: number) => void }) {
  const [test, setTest] = useState<Testgezin[]>([]);
  const [founders, setFounders] = useState<Founder[]>([]);
  const [filter, setFilter] = useState<"" | Status>("");
  const [err, setErr] = useState("");
  const [geladen, setGeladen] = useState(false);
  const [bezig, setBezig] = useState<number | null>(null);
  const [ok, setOk] = useState("");
  const [bellen, setBellen] = useState<Testgezin | null>(null);

  const laad = () => supabase.rpc("admin_website_aanmeldingen").then(({ data, error }) => {
    setGeladen(true);
    if (error) return setErr(errText(error));
    const t = (data?.testgezinnen as Testgezin[]) ?? [];
    setTest(t);
    setFounders((data?.founders as Founder[]) ?? []);
    bijgewerkt?.(t.filter((x) => x.status === "nieuw").length);
  });
  useEffect(() => { laad(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const zet = async (id: number, status: Status) => {
    const { error } = await supabase.rpc("admin_testgezin_status", { p_id: id, p_status: status });
    if (error) return setErr(errText(error));
    laad();
  };
  // Goedkeuren: Supabase maakt een account en mailt het gezin een link om zelf een wachtwoord te kiezen.
  const nodigUit = async (t: Testgezin) => {
    const opnieuw = t.uitgenodigd_op || t.heeft_account;
    if (!window.confirm(opnieuw
      ? `${t.email} opnieuw een link sturen om een wachtwoord te kiezen?`
      : `${t.email} goedkeuren als testgezin? Het gezin krijgt een uitnodigingsmail om een wachtwoord te kiezen en kan daarna inloggen.`)) return;
    setErr(""); setOk(""); setBezig(t.id);
    const { data, error } = await supabase.functions.invoke("testgezin-uitnodigen", { body: { id: t.id } });
    setBezig(null);
    const fout = (data as { error?: string } | null)?.error;
    if (error || fout) {
      let m = fout ?? errText(error);
      const ctx = (error as { context?: Response } | null)?.context;
      if (!fout && ctx?.json) m = ((await ctx.json().catch(() => null)) as { error?: string } | null)?.error ?? m;
      return setErr(m);
    }
    setOk((data as { soort?: string })?.soort === "wachtwoordlink"
      ? `${t.email} had al een account en kreeg een link om een wachtwoord te kiezen.`
      : `Uitnodiging verstuurd naar ${t.email}.`);
    laad();
  };
  const verwijder = async (t: Testgezin) => {
    if (!window.confirm(`Aanmelding van ${t.email} definitief verwijderen?`)) return;
    const { error } = await supabase.rpc("admin_testgezin_verwijderen", { p_id: t.id });
    if (error) return setErr(errText(error));
    laad();
  };

  const tel = (s: Status) => test.filter((t) => t.status === s).length;
  const lijst = test.filter((t) => !filter || t.status === filter);

  return (
    <>
      <Pushberichten />
      {bellen && <HulpGesprek testgezinId={bellen.id} naam={bellen.voornaam || bellen.email} sluit={() => setBellen(null)} />}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Testgezinnen</h3>
        <p className="muted">Aanmeldingen via nestmundo.com/testgezin. Zet de status bij als je iemand mailt of spreekt.
          Met <b>Goedkeuren</b> krijgt het gezin een uitnodigingsmail en kiest het zelf een wachtwoord; daarna kan het inloggen in de app.
          Verwijder een aanmelding na de test, of als het gezin daarom vraagt.
          Met <b>📞 Bellen</b> bel je een ouder die al heeft ingelogd: die krijgt een oproep in de app en kiest zelf of die opneemt.
          Tijdens het gesprek zie je op welke pagina van de app de ouder is.</p>
        {err && <div className="error">{err}</div>}
        {ok && <div className="ok">{ok}</div>}
        <div className="row">
          {([["", `Alles (${test.length})`], ...(Object.keys(STATUS) as Status[]).map((s) => [s, `${STATUS[s]} (${tel(s)})`])] as [typeof filter, string][]).map(([k, l]) => (
            <button key={k || "alles"} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <table className="stack" style={{ marginTop: "1rem" }}>
          <thead><tr><th>Wie</th><th>Waar</th><th>Kinderen</th><th>Grootste zorg</th><th>Aangemeld</th><th>Status</th><th>Toegang</th><th></th></tr></thead>
          <tbody>{lijst.map((t) => (
            <tr key={t.id}>
              <td className="kop"><a href={`mailto:${t.email}`}>{t.voornaam ? `${t.voornaam} · ` : ""}{t.email}</a>
                {t.gesprek && <div className="muted" style={{ fontSize: ".8rem" }}>Wil een gesprek</div>}</td>
              <td data-label="Waar">{t.fase ? FASE[t.fase] ?? t.fase : "–"}{t.regio ? ` · ${t.regio}` : ""}</td>
              <td data-label="Kinderen">{t.leeftijden.join(", ")} jaar</td>
              <td data-label="Grootste zorg" style={{ whiteSpace: "pre-wrap" }}>{t.zorg ?? "–"}</td>
              <td data-label="Aangemeld">{d(t.aangemeld_op)}{t.bron ? <div className="muted" style={{ fontSize: ".8rem" }}>{t.bron}</div> : null}</td>
              <td data-label="Status">
                <select value={t.status} onChange={(e) => zet(t.id, e.target.value as Status)} aria-label="Status">
                  {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
                </select>
              </td>
              <td data-label="Toegang">
                {t.heeft_ingelogd ? <span>Heeft ingelogd
                    <div><button disabled={!!bellen} onClick={() => setBellen(t)} title="Videobellen met de ouder; de ouder kiest zelf of die opneemt">📞 Bellen</button></div></span>
                  : t.uitgenodigd_op ? <span className="muted">Uitgenodigd {d(t.uitgenodigd_op)}</span>
                  : t.heeft_account ? <span className="muted">Heeft al een account</span>
                  : <span className="muted">Nog geen account</span>}
                {!t.heeft_ingelogd && (
                  <div><button className={t.uitgenodigd_op || t.heeft_account ? "link" : ""} disabled={bezig === t.id} onClick={() => nodigUit(t)}>
                    {bezig === t.id ? "Bezig…" : t.uitgenodigd_op || t.heeft_account ? "Opnieuw sturen" : "Goedkeuren"}
                  </button></div>
                )}
              </td>
              <td><button className="link" onClick={() => verwijder(t)}>Verwijderen</button></td>
            </tr>
          ))}</tbody>
        </table>
        {geladen && !err && lijst.length === 0 && <p className="muted">Nog geen aanmeldingen{filter ? " met deze status" : ""}.</p>}
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Founder-gezinnen op de wachtlijst</h3>
        <p className="muted">Aanmeldingen als founder-gezin via het formulier op de homepage.</p>
        <table className="stack">
          <thead><tr><th>Wie</th><th>Plan</th><th>Land</th><th>Kinderen</th><th>Aangemeld</th></tr></thead>
          <tbody>{founders.map((f) => (
            <tr key={f.email}>
              <td className="kop"><a href={`mailto:${f.email}`}>{f.voornaam ? `${f.voornaam} · ` : ""}{f.email}</a></td>
              <td data-label="Plan">{f.verhuisplan ?? "–"}</td>
              <td data-label="Land">{f.regio ?? "–"}</td>
              <td data-label="Kinderen">{f.kinderen ?? "–"}</td>
              <td data-label="Aangemeld">{d(f.aangemeld_op)}{f.bron ? <div className="muted" style={{ fontSize: ".8rem" }}>{f.bron}</div> : null}</td>
            </tr>
          ))}</tbody>
        </table>
        {geladen && !err && founders.length === 0 && <p className="muted">Nog geen founder-aanmeldingen.</p>}
      </div>
    </>
  );
}
