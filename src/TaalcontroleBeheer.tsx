import { Fragment, useEffect, useState } from "react";
import { errText, supabase } from "./supabase";
import Taalcontrole, { type TaalInfo } from "./Taalcontrole";

// Beheer van de taalcontrole: hoeveel er per taal te controleren is, wie welke taal controleert (met uurprijs),
// gewerkte uren en uitbetalen. Daaronder kan de beheerder zelf ook controleren.
// Een controleur logt in op dit zelfde adres (admin.nestmundo.com) en ziet dan alleen het controlescherm.

interface Open { taal: string; naam_nl: string; vlag: string; prio1_open: number; totaal: number; goed: number; nieuw: number; opnieuw: number; controleurs: number }
interface Controleur {
  user_id: string; naam: string; email: string | null; talen: string[]; uurprijs_cent: number; actief: boolean; created_at: string;
  open_sec: number; maand_sec: number; maand_beoordeeld: number; maand_fout: number; laatst: string | null; loopt: boolean;
}
interface Blok { id: number; taal: string | null; start: string; laatst: string; sec: number; beoordeeld: number; uitbetaald_op: string | null }

const euro = (c: number) => `€ ${(c / 100).toFixed(2).replace(".", ",")}`;
const uren = (sec: number) => `${Math.floor(sec / 3600)}u ${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}m`;
const bedrag = (sec: number, prijs: number) => euro(Math.round((sec / 3600) * prijs));
const d = (s: string | null) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" }) : "–");
const wachtwoordMaken = () => {
  const tekens = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(r, (x) => tekens[x % tekens.length]).join("");
};

export default function TaalcontroleBeheer() {
  const [open, setOpen] = useState<Open[]>([]);
  const [lijst, setLijst] = useState<Controleur[]>([]);
  const [talen, setTalen] = useState<TaalInfo[]>([]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [bewerk, setBewerk] = useState<Partial<Controleur> & { wachtwoord?: string } | null>(null);
  const [urenVan, setUrenVan] = useState<string | null>(null);
  const [blokken, setBlokken] = useState<Blok[]>([]);
  const [zelf, setZelf] = useState(false);

  const laad = async () => {
    const [o, c, ik] = await Promise.all([supabase.rpc("admin_taalcontrole_open"), supabase.rpc("admin_taalcontroleurs"), supabase.rpc("taalcontrole_ik")]);
    if (o.error || c.error) return setErr(errText(o.error ?? c.error));
    setOpen((o.data as Open[]) ?? []);
    setLijst((c.data as Controleur[]) ?? []);
    setTalen(((ik.data as { talen?: TaalInfo[] })?.talen) ?? []);
  };
  useEffect(() => { laad(); }, []);

  const opslaan = async () => {
    if (!bewerk) return;
    setErr(""); setMsg("");
    const { data, error } = await supabase.functions.invoke("taalcontroleur", {
      body: { email: bewerk.email, naam: bewerk.naam, talen: bewerk.talen ?? [], uurprijs_cent: bewerk.uurprijs_cent ?? 0,
        actief: bewerk.actief !== false, wachtwoord: bewerk.wachtwoord },
    });
    const fout = (data as { error?: string } | null)?.error;
    if (error || fout) {
      let m = fout ?? errText(error);
      try { m = (await (error as { context?: Response }).context?.json())?.error ?? m; } catch { /* geen json */ }
      return setErr(m);
    }
    setMsg((data as { nieuw?: boolean }).nieuw
      ? `Account gemaakt. Stuur ${bewerk.naam} het adres admin.nestmundo.com, het e-mailadres ${bewerk.email} en het tijdelijke wachtwoord ${bewerk.wachtwoord}. Bij de eerste keer inloggen kiest ${bewerk.naam} een eigen wachtwoord.`
      : `Opgeslagen. ${bewerk.naam} logt in op admin.nestmundo.com met het bestaande account.`);
    setBewerk(null);
    laad();
  };

  const uitbetaald = async (c: Controleur) => {
    if (!window.confirm(`Alle afgesloten uren van ${c.naam} (${uren(c.open_sec)}, ${bedrag(c.open_sec, c.uurprijs_cent)}) als uitbetaald markeren?`)) return;
    const { data, error } = await supabase.rpc("admin_taalcontrole_uitbetaald", { p_user: c.user_id });
    if (error) return setErr(errText(error));
    const r = data as { sec: number; bedrag_cent: number };
    setMsg(`${c.naam}: ${uren(r.sec)} als uitbetaald gemarkeerd (${euro(r.bedrag_cent)}).`);
    laad();
  };

  const toonUren = async (c: Controleur) => {
    if (urenVan === c.user_id) return setUrenVan(null);
    const { data, error } = await supabase.rpc("admin_taalcontrole_uren", { p_user: c.user_id });
    if (error) return setErr(errText(error));
    setBlokken((data as Blok[]) ?? []);
    setUrenVan(c.user_id);
  };

  const naam = (t: string) => { const i = talen.find((x) => x.taal === t); return i ? `${i.vlag} ${i.naam_nl}` : t; };

  return (
    <>
      {err && <div className="error">{err}</div>}
      {msg && <div className="ok">{msg}</div>}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Te controleren per taal</h3>
        <p className="muted">Elke tekst telt één keer, ook als hij op meer plekken staat. Begin bij "Leren en spelen": dat horen kinderen het meest.
          Nieuw = nog nooit bekeken, of de tekst is sindsdien veranderd (bijvoorbeeld door een nieuwe les of een nieuw spel).
          Opnieuw = afgekeurd, er is een nieuwe versie gemaakt en die moet de controleur nog beluisteren.</p>
        <table className="stack">
          <thead><tr><th>Taal</th><th>Goedgekeurd</th><th>Leren en spelen nog open</th><th>Nieuw</th><th>Opnieuw</th><th>Controleurs</th></tr></thead>
          <tbody>{open.map((o) => (
            <tr key={o.taal}>
              <td className="kop">{o.vlag} {o.naam_nl}</td>
              <td data-label="Goedgekeurd">{o.goed} van {o.totaal} ({o.totaal ? Math.floor((o.goed / o.totaal) * 100) : 0}%)</td>
              <td data-label="Leren en spelen nog open">{o.prio1_open}</td>
              <td data-label="Nieuw">{o.nieuw}</td>
              <td data-label="Opnieuw">{o.opnieuw}</td>
              <td data-label="Controleurs">{o.controleurs || <span style={{ color: "var(--rood)" }}>nog niemand</span>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3 style={{ margin: 0 }}>Taalcontroleurs</h3>
          <button onClick={() => setBewerk({ naam: "", email: "", talen: [], uurprijs_cent: 1500, actief: true, wachtwoord: wachtwoordMaken() })}>+ Toevoegen</button>
        </div>
        <p className="muted">Een controleur logt in op admin.nestmundo.com en ziet alleen de teksten van zijn eigen talen, in die taal.
          De klok loopt zolang hij bezig is en stopt vanzelf na 10 minuten niets doen.</p>

        {bewerk && (
          <div className="card" style={{ background: "var(--sand)" }}>
            <label htmlFor="tc-naam">Naam</label>
            <input id="tc-naam" type="text" value={bewerk.naam ?? ""} onChange={(e) => setBewerk({ ...bewerk, naam: e.target.value })} />
            <label htmlFor="tc-email">E-mailadres</label>
            <input id="tc-email" type="email" value={bewerk.email ?? ""} disabled={!!bewerk.user_id} onChange={(e) => setBewerk({ ...bewerk, email: e.target.value })} />
            <label>Talen</label>
            <div className="row">{talen.map((t) => (
              <label key={t.taal} className="chip" style={{ margin: 0 }}>
                <input type="checkbox" style={{ width: "auto" }} checked={(bewerk.talen ?? []).includes(t.taal)}
                  onChange={(e) => setBewerk({ ...bewerk, talen: e.target.checked ? [...(bewerk.talen ?? []), t.taal] : (bewerk.talen ?? []).filter((x) => x !== t.taal) })} />
                {t.vlag} {t.naam_nl}
              </label>
            ))}</div>
            <label htmlFor="tc-prijs">Uurprijs (€)</label>
            <input id="tc-prijs" type="number" min={0} step={0.5} value={(bewerk.uurprijs_cent ?? 0) / 100}
              onChange={(e) => setBewerk({ ...bewerk, uurprijs_cent: Math.round(Number(e.target.value) * 100) })} />
            {!bewerk.user_id && <>
              <label htmlFor="tc-ww">Tijdelijk wachtwoord (alleen nodig als er nog geen account is)</label>
              <input id="tc-ww" type="text" value={bewerk.wachtwoord ?? ""} onChange={(e) => setBewerk({ ...bewerk, wachtwoord: e.target.value })} />
            </>}
            {bewerk.user_id && (
              <label className="row" style={{ gap: ".5rem", fontWeight: "normal" }}>
                <input type="checkbox" style={{ width: "auto" }} checked={bewerk.actief !== false} onChange={(e) => setBewerk({ ...bewerk, actief: e.target.checked })} />
                Actief (uitzetten = kan niet meer controleren; uren blijven bewaard)
              </label>
            )}
            <div className="row" style={{ marginTop: ".75rem" }}>
              <button onClick={opslaan}>Opslaan</button>
              <button className="link" onClick={() => setBewerk(null)}>Annuleren</button>
            </div>
          </div>
        )}

        {lijst.length === 0 && <p className="muted">Nog geen taalcontroleurs.</p>}
        {lijst.length > 0 && (
          <table className="stack">
            <thead><tr><th>Naam</th><th>Talen</th><th>Deze maand</th><th>Nog te betalen</th><th></th></tr></thead>
            <tbody>{lijst.map((c) => (
              <Fragment key={c.user_id}>
                <tr style={c.actief ? undefined : { opacity: .55 }}>
                  <td className="kop">{c.loopt ? "🟢 " : ""}{c.naam}<div className="muted" style={{ fontSize: ".8rem" }}>{c.email} · {euro(c.uurprijs_cent)}/uur</div></td>
                  <td data-label="Talen">{c.talen.map(naam).join(", ") || "–"}</td>
                  <td data-label="Deze maand">{uren(c.maand_sec)} · {c.maand_beoordeeld} beoordeeld, {c.maand_fout} afgekeurd
                    <div className="muted" style={{ fontSize: ".8rem" }}>Laatst bezig: {d(c.laatst)}</div></td>
                  <td data-label="Nog te betalen"><b>{bedrag(c.open_sec, c.uurprijs_cent)}</b><div className="muted">{uren(c.open_sec)}</div></td>
                  <td>
                    <div className="row" style={{ gap: ".5rem" }}>
                      <button className="link" onClick={() => setBewerk({ ...c })}>Bewerken</button>
                      <button className="link" onClick={() => toonUren(c)}>Uren</button>
                      {c.open_sec > 0 && <button className="link" onClick={() => uitbetaald(c)}>Uitbetaald</button>}
                    </div>
                  </td>
                </tr>
                {urenVan === c.user_id && (
                  <tr><td colSpan={5}>
                    {blokken.length === 0 ? <p className="muted">Nog geen uren.</p> : (
                      <table><tbody>{blokken.map((b) => (
                        <tr key={b.id}><td>{d(b.start)}</td><td>{uren(b.sec)}</td><td>{b.beoordeeld} beoordeeld</td><td>{b.taal?.toUpperCase() ?? ""}</td>
                          <td className="muted">{b.uitbetaald_op ? `betaald ${new Date(b.uitbetaald_op).toLocaleDateString("nl-NL")}` : "open"}</td></tr>
                      ))}</tbody></table>
                    )}
                  </td></tr>
                )}
              </Fragment>
            ))}</tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3 style={{ margin: 0 }}>Zelf controleren</h3>
          <button className="secondary" onClick={() => setZelf(!zelf)}>{zelf ? "Verbergen" : "Openen"}</button>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>Hetzelfde scherm als de controleurs zien (alleen in het Nederlands), bijvoorbeeld om zelf het Nederlands te controleren.
          Als beheerder kun je ook een hele pagina in één keer goedkeuren. Voor beheerders loopt er geen klok.</p>
      </div>
      {zelf && talen.length > 0 && <Taalcontrole talen={talen} beheerder />}
    </>
  );
}
