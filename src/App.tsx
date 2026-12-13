import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, uitloggen } from "./supabase";
import Login from "./Login";
import Mfa from "./Mfa";
import Dashboard from "./Dashboard";
import Versie from "./Versie";
import Taalcontrole, { type TaalInfo } from "./Taalcontrole";
import WachtwoordKiezen from "./WachtwoordKiezen";
import { useTeksten } from "./teksten";

type Stage = "loading" | "login" | "mfa" | "ready" | "controleur" | "wachtwoord";
interface Ik { beheerder: boolean; controleur: { naam: string; talen: string[] } | null; talen: TaalInfo[] }

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [stage, setStage] = useState<Stage>("loading");
  const [ik, setIk] = useState<Ik | null>(null);
  // Een taalcontroleur (geen beheerder) ziet alleen het controlescherm, in de eigen taal en zonder tweede stap:
  // er staan daar geen gegevens van gezinnen.
  const schermtaal = ik && !ik.beheerder ? ik.controleur?.talen[0] ?? "nl" : "nl";
  const t = useTeksten(schermtaal);

  const evaluate = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) return setStage("login");
    const { data: wie } = await supabase.rpc("taalcontrole_ik");
    const w = (wie as Ik | null) ?? null;
    setIk(w);
    if (w?.controleur && s.user.user_metadata?.wachtwoord_wijzigen) return setStage("wachtwoord");
    if (w && !w.beheerder && w.controleur) return setStage("controleur");
    // Tweestapsverificatie staat aan of uit via public.platform_settings (zie de migratie in de app-repo).
    const { data: nodig } = await supabase.rpc("admin_mfa_required");
    if (nodig === false) return setStage("ready");
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setStage(data?.currentLevel === "aal2" ? "ready" : "mfa");
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => evaluate(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { evaluate(s); });
    return () => sub.subscription.unsubscribe();
  }, [evaluate]);

  const logout = () => uitloggen();

  return (
    <>
      <header className="top">
        <span className="brand"><img src="/logo-donker.svg" alt="Nestmundo" className="brand-logo" /> beheer</span>
        {session && <div className="row top-user"><span className="top-email">{session.user.email}</span><button className="link" onClick={logout}>{stage === "controleur" || stage === "wachtwoord" ? t("ui.taalcontrole.uitloggen") : "Uitloggen"}</button></div>}
      </header>
      {stage === "loading" && <div className="wrap"><p className="muted">Even laden…</p></div>}
      {stage === "login" && <Login />}
      {stage === "mfa" && <Mfa onDone={() => supabase.auth.getSession().then(({ data }) => evaluate(data.session))} />}
      {stage === "ready" && <Dashboard />}
      {stage === "wachtwoord" && <WachtwoordKiezen taal={schermtaal} onDone={() => supabase.auth.getSession().then(({ data }) => evaluate(data.session))} />}
      {stage === "controleur" && ik?.controleur && (
        <div className="wrap"><Taalcontrole talen={ik.talen.filter((x) => ik.controleur!.talen.includes(x.taal))} beheerder={false} /></div>
      )}
      {stage !== "loading" && <Versie />}
    </>
  );
}
