import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Offerteaanvragen van werkgevers via de website (nestmundo.com/werkgevers/ en vertalingen).
// Staffels: tot 25 gezinnen €1.500, tot 100 gezinnen €5.000, meer dan 100 op aanvraag (per jaar, excl. btw).

interface Offerte {
  id: number; aangevraagd_op: string; bedrijf: string; naam: string; functie: string | null; email: string;
  telefoon: string | null; staffel: string; aantal_gezinnen: number | null; landen: string | null; bericht: string | null;
  taal: string; bron: string | null; status: Status; status_at: string | null;
}
type Status = "nieuw" | "gemaild" | "offerte_verstuurd" | "klant" | "past_niet";

const STATUS: Record<Status, string> = {
  nieuw: "Nieuw", gemaild: "Gemaild of gebeld", offerte_verstuurd: "Offerte verstuurd", klant: "Klant", past_niet: "Past niet",
};
const STAFFEL: Record<string, string> = {
  "tot-25": "Tot 25 gezinnen (€1.500)", "tot-100": "Tot 100 gezinnen (€5.000)", "meer-100": "Meer dan 100 (op aanvraag)",
};
const d = (s: string | null) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" }) : "–");

export async function telNieuweOffertes(): Promise<number> {
  const { data, error } = await supabase.rpc("admin_werkgever_offertes");
  if (error) throw error;
  return ((data as Offerte[]) ?? []).filter((o) => o.status === "nieuw").length;
}

export default function Werkgevers({ bijgewerkt }: { bijgewerkt?: (n: number) => void }) {
  const [lijst, setLijst] = useState<Offerte[]>([]);
  const [filter, setFilter] = useState<"" | Status>("");
  const [err, setErr] = useState("");
  const [geladen, setGeladen] = useState(false);

  const laad = () => supabase.rpc("admin_werkgever_offertes").then(({ data, error }) => {
    setGeladen(true);
    if (error) return setErr(/werkgever_offertes/.test(error.message) ? "De tabel voor werkgevers staat nog niet in de database." : errText(error));
    const o = (data as Offerte[]) ?? [];
    setLijst(o);
    bijgewerkt?.(o.filter((x) => x.status === "nieuw").length);
  });
  useEffect(() => { laad(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const zet = async (id: number, status: Status) => {
    const { error } = await supabase.rpc("admin_werkgever_offerte_status", { p_id: id, p_status: status });
    if (error) return setErr(errText(error));
    laad();
  };
  const verwijder = async (o: Offerte) => {
    if (!window.confirm(`Aanvraag van ${o.bedrijf} definitief verwijderen?`)) return;
    const { error } = await supabase.rpc("admin_werkgever_offerte_verwijderen", { p_id: o.id });
    if (error) return setErr(errText(error));
    laad();
  };

  const tel = (s: Status) => lijst.filter((o) => o.status === s).length;
  const zichtbaar = lijst.filter((o) => !filter || o.status === filter);

  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Offerteaanvragen van werkgevers</h3>
      <p className="muted">Aanvragen via nestmundo.com/werkgevers. Op de website beloven we binnen twee werkdagen contact.
        Zet de status bij als je iemand mailt of een offerte stuurt. Wordt het niets, verwijder de aanvraag dan.</p>
      {err && <div className="error">{err}</div>}
      <div className="row">
        {([["", `Alles (${lijst.length})`], ...(Object.keys(STATUS) as Status[]).map((s) => [s, `${STATUS[s]} (${tel(s)})`])] as [typeof filter, string][]).map(([k, l]) => (
          <button key={k || "alles"} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <table className="stack" style={{ marginTop: "1rem" }}>
        <thead><tr><th>Organisatie</th><th>Contact</th><th>Omvang</th><th>Landen en vraag</th><th>Aangevraagd</th><th>Status</th><th></th></tr></thead>
        <tbody>{zichtbaar.map((o) => (
          <tr key={o.id}>
            <td className="kop">{o.bedrijf}<div className="muted" style={{ fontSize: ".8rem" }}>Taal: {o.taal.toUpperCase()}</div></td>
            <td data-label="Contact">{o.naam}{o.functie ? ` · ${o.functie}` : ""}
              <div><a href={`mailto:${o.email}`}>{o.email}</a></div>
              {o.telefoon && <div><a href={`tel:${o.telefoon.replace(/[^0-9+]/g, "")}`}>{o.telefoon}</a></div>}</td>
            <td data-label="Omvang">{STAFFEL[o.staffel] ?? o.staffel}{o.aantal_gezinnen ? <div className="muted">ca. {o.aantal_gezinnen} gezinnen per jaar</div> : null}</td>
            <td data-label="Landen en vraag" style={{ whiteSpace: "pre-wrap" }}>{o.landen ?? "–"}{o.bericht ? <div className="muted">{o.bericht}</div> : null}</td>
            <td data-label="Aangevraagd">{d(o.aangevraagd_op)}{o.bron ? <div className="muted" style={{ fontSize: ".8rem" }}>{o.bron}</div> : null}</td>
            <td data-label="Status">
              <select value={o.status} onChange={(e) => zet(o.id, e.target.value as Status)} aria-label="Status">
                {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
              </select>
            </td>
            <td><button className="link" onClick={() => verwijder(o)}>Verwijderen</button></td>
          </tr>
        ))}</tbody>
      </table>
      {geladen && !err && zichtbaar.length === 0 && <p className="muted">Nog geen aanvragen{filter ? " met deze status" : ""}.</p>}
    </div>
  );
}
