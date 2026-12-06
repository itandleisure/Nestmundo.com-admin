import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

interface Overview {
  families: number; families_onboarded: number; families_new_7d: number; members_by_role: Record<string, number>;
  active_1d: number; active_7d: number; active_30d: number; learn_sessions_7d: number; tickets_open: number; tickets_answered: number;
}
interface FamilyRow {
  id: string; name: string; language: string; learn_language: string | null; created_at: string; onboarded_at: string | null;
  owner_email: string | null; parents: number; children: number; grandparents: number; last_seen_at: string | null;
}
interface TicketRow {
  id: string; subject: string; status: string; created_at: string; updated_at: string; family_name: string | null;
  requester_email: string | null; messages: number;
}
interface Msg { id: string; body: string; from_staff: boolean; created_at: string }

const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("nl-NL") : "–");
const STATUS: Record<string, string> = { open: "Open", answered: "Beantwoord", closed: "Gesloten" };

export default function Dashboard() {
  const [tab, setTab] = useState<"overzicht" | "gezinnen" | "tickets">("overzicht");
  const [ov, setOv] = useState<Overview | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("admin_overview").then(({ data, error }) => {
      if (error) setErr(/beheerders/.test(error.message) ? "Dit account is geen beheerder van Nestmundo." : errText(error));
      else setOv(data as Overview);
    });
  }, []);

  if (err) return <div className="wrap"><div className="error">{err}</div></div>;

  return (
    <div className="wrap">
      <nav className="tabs">
        {(["overzicht", "gezinnen", "tickets"] as const).map((t) => (
          <button key={t} className={tab === t ? "" : "secondary"} onClick={() => setTab(t)}>
            {t === "overzicht" ? "Overzicht" : t === "gezinnen" ? "Gezinnen" : `Supporttickets${ov?.tickets_open ? ` (${ov.tickets_open})` : ""}`}
          </button>
        ))}
      </nav>
      {tab === "overzicht" && ov && <Stats ov={ov} />}
      {tab === "gezinnen" && <Families />}
      {tab === "tickets" && <Tickets />}
    </div>
  );
}

function Stats({ ov }: { ov: Overview }) {
  const r = ov.members_by_role;
  const items: [string, number][] = [
    ["Gezinnen", ov.families], ["Keuzehulp afgerond", ov.families_onboarded], ["Nieuw (7 dagen)", ov.families_new_7d],
    ["Actief vandaag", ov.active_1d], ["Actief (7 dagen)", ov.active_7d], ["Actief (30 dagen)", ov.active_30d],
    ["Ouders", (r.owner ?? 0) + (r.parent ?? 0)], ["Kinderen", r.child ?? 0], ["Opa's en oma's", r.grandparent ?? 0],
    ["Leersessies (7 dagen)", ov.learn_sessions_7d], ["Open tickets", ov.tickets_open], ["Beantwoord", ov.tickets_answered],
  ];
  return <div className="stats">{items.map(([l, v]) => <div className="stat" key={l}><b>{v}</b>{l}</div>)}</div>;
}

function Families() {
  const [rows, setRows] = useState<FamilyRow[]>([]);
  const [q, setQ] = useState("");
  const load = (search: string) => supabase.rpc("admin_families", { p_search: search || null, p_limit: 200 })
    .then(({ data }) => setRows((data as FamilyRow[]) ?? []));
  useEffect(() => { load(""); }, []);
  return (
    <div className="card">
      <form className="row" onSubmit={(e) => { e.preventDefault(); load(q); }}>
        <input type="text" placeholder="Zoek op gezinsnaam of e-mail" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360 }} />
        <button>Zoeken</button>
      </form>
      <table style={{ marginTop: "1rem" }}>
        <thead><tr><th>Gezin</th><th>Hoofdouder</th><th>Ouders</th><th>Kinderen</th><th>Opa/oma</th><th>Taal / leert</th><th>Aangemeld</th><th>Laatst actief</th></tr></thead>
        <tbody>{rows.map((f) => (
          <tr key={f.id}>
            <td>{f.name}{!f.onboarded_at && <span className="muted"> (keuzehulp niet af)</span>}</td>
            <td>{f.owner_email ?? "–"}</td><td>{f.parents}</td><td>{f.children}</td><td>{f.grandparents}</td>
            <td>{f.language} / {f.learn_language ?? "–"}</td><td>{d(f.created_at)}</td><td>{d(f.last_seen_at)}</td>
          </tr>
        ))}</tbody>
      </table>
      {rows.length === 0 && <p className="muted">Geen gezinnen gevonden.</p>}
    </div>
  );
}

function Tickets() {
  const [filter, setFilter] = useState<string>("open");
  const [rows, setRows] = useState<TicketRow[]>([]);
  const [open, setOpen] = useState<TicketRow | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");

  const load = () => supabase.rpc("admin_tickets", { p_status: filter || null }).then(({ data }) => setRows((data as TicketRow[]) ?? []));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function show(t: TicketRow) {
    setOpen(t);
    const { data } = await supabase.from("support_messages").select("id, body, from_staff, created_at").eq("ticket_id", t.id).order("created_at");
    setMsgs((data as Msg[]) ?? []);
  }
  async function send(status: string | null) {
    if (!open) return;
    setErr("");
    const { error } = await supabase.rpc("reply_ticket", { p_ticket_id: open.id, p_body: reply.trim() || null, p_status: status });
    if (error) return setErr(errText(error));
    setReply("");
    await show({ ...open, status: status ?? "answered" });
    load();
  }

  if (open) return (
    <div className="card">
      <button className="link" onClick={() => { setOpen(null); load(); }}>← Alle tickets</button>
      <h2 style={{ marginTop: ".5rem" }}>{open.subject}</h2>
      <p className="muted">{open.requester_email} · {open.family_name ?? "geen gezin"} · {STATUS[open.status]}</p>
      {msgs.map((m) => (
        <div key={m.id} className="card" style={{ background: m.from_staff ? "var(--groenbg)" : "#fff" }}>
          <div className="muted">{m.from_staff ? "Nestmundo" : "Gebruiker"} · {new Date(m.created_at).toLocaleString("nl-NL")}</div>
          <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
        </div>
      ))}
      <textarea placeholder="Antwoord" value={reply} onChange={(e) => setReply(e.target.value)} />
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: ".5rem" }}>
        <button onClick={() => send(null)} disabled={!reply.trim()}>Antwoord versturen</button>
        <button className="secondary" onClick={() => send("closed")}>Sluiten</button>
      </div>
      <p className="muted">De gebruiker ziet je antwoord in de app bij "Hulp en vragen". E-mailmeldingen komen later.</p>
    </div>
  );

  return (
    <div className="card">
      <div className="row">
        {[["open", "Open"], ["answered", "Beantwoord"], ["closed", "Gesloten"], ["", "Alles"]].map(([k, l]) => (
          <button key={k} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <table style={{ marginTop: "1rem" }}>
        <thead><tr><th>Onderwerp</th><th>Van</th><th>Gezin</th><th>Status</th><th>Berichten</th><th>Bijgewerkt</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => show(t)}>
            <td><a href="#" onClick={(e) => e.preventDefault()}>{t.subject}</a></td><td>{t.requester_email ?? "–"}</td>
            <td>{t.family_name ?? "–"}</td><td>{STATUS[t.status]}</td><td>{t.messages}</td><td>{d(t.updated_at)}</td>
          </tr>
        ))}</tbody>
      </table>
      {rows.length === 0 && <p className="muted">Geen tickets.</p>}
    </div>
  );
}
