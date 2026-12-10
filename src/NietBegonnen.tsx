import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Aangemeld, maar nog niks mee gedaan. Onder "Gezinnen" staat alleen wie al een gezin heeft:
// een gezin ontstaat pas in stap 2 van de keuzehulp. Hier zie je ook de accounts daarvoor.

interface Rij {
  user_id: string | null; email: string | null; stap: "onbevestigd" | "geen_gezin" | "keuzehulp";
  aangemeld_at: string; laatst_ingelogd_at: string | null; family_id: string | null; family_name: string | null;
}

const STAP: Record<Rij["stap"], { kort: string; uitleg: string }> = {
  onbevestigd: { kort: "E-mail niet bevestigd", uitleg: "Account aangemaakt, maar nog niet op de bevestigingslink in de mail geklikt." },
  geen_gezin: { kort: "Nog geen gezin", uitleg: "E-mail bevestigd, maar de keuzehulp niet gestart: er is nog geen gezin aangemaakt." },
  keuzehulp: { kort: "Keuzehulp niet af", uitleg: "Gezin aangemaakt, maar de keuzehulp (kinderen toevoegen en afronden) is nog niet klaar." },
};
const d = (s: string | null) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" }) : "–");

export async function telNietBegonnen(): Promise<number> {
  const { data, error } = await supabase.rpc("admin_onafgemaakte_aanmeldingen");
  if (error) throw error;
  return ((data as Rij[]) ?? []).length;
}

export default function NietBegonnen({ bijgewerkt }: { bijgewerkt?: (n: number) => void }) {
  const [rows, setRows] = useState<Rij[]>([]);
  const [filter, setFilter] = useState<"" | Rij["stap"]>("");
  const [err, setErr] = useState("");
  const [geladen, setGeladen] = useState(false);

  useEffect(() => {
    supabase.rpc("admin_onafgemaakte_aanmeldingen").then(({ data, error }) => {
      setGeladen(true);
      if (error) return setErr(errText(error));
      const lijst = (data as Rij[]) ?? [];
      setRows(lijst);
      bijgewerkt?.(lijst.length);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tel = (s: Rij["stap"]) => rows.filter((r) => r.stap === s).length;
  const lijst = rows.filter((r) => !filter || r.stap === filter);

  return (
    <div className="card">
      <p className="muted">Mensen die zich hebben aangemeld, maar nog niet echt begonnen zijn. Kinderaccounts, taalcoaches en beheerders staan hier niet bij.
        Een account zonder gezin kan ook een taalcoach zijn die zijn profiel nog niet invulde, of een ouder die een uitnodiging nog niet heeft geopend.</p>
      {err && <div className="error">{err}</div>}
      <div className="stats">
        {(Object.keys(STAP) as Rij["stap"][]).map((s) => (
          <div className="stat" key={s} title={STAP[s].uitleg}><b>{tel(s)}</b>{STAP[s].kort}</div>
        ))}
      </div>
      <div className="row">
        {([["", `Alles (${rows.length})`], ...(Object.keys(STAP) as Rij["stap"][]).map((s) => [s, STAP[s].kort])] as [typeof filter, string][]).map(([k, l]) => (
          <button key={k || "alles"} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <table className="stack" style={{ marginTop: "1rem" }}>
        <thead><tr><th>E-mail</th><th>Waar gebleven</th><th>Gezin</th><th>Aangemeld</th><th>Laatst ingelogd</th></tr></thead>
        <tbody>{lijst.map((r) => (
          <tr key={`${r.stap}-${r.user_id ?? r.family_id}`}>
            <td className="kop">{r.email ?? "–"}</td>
            <td data-label="Waar gebleven" title={STAP[r.stap].uitleg}>{STAP[r.stap].kort}</td>
            <td data-label="Gezin">{r.family_name ?? "–"}</td>
            <td data-label="Aangemeld">{d(r.aangemeld_at)}</td>
            <td data-label="Laatst ingelogd">{d(r.laatst_ingelogd_at)}</td>
          </tr>
        ))}</tbody>
      </table>
      {geladen && !err && lijst.length === 0 && <p className="muted">Niemand: iedereen die zich aanmeldde is ook begonnen.</p>}
    </div>
  );
}
