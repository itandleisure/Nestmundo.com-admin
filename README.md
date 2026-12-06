# Nestmundo beheer (admin.nestmundo.com)

Beheeromgeving voor het Nestmundo-team.

- Inloggen met e-mail en wachtwoord, daarna een code uit een authenticator-app (MFA).
  De tweede stap staat **voorlopig uit** (schakelaar in Supabase). Weer aan zetten in de SQL Editor:
  `update public.platform_settings set admin_mfa_required = true;`
  De database geeft beheergegevens alleen vrij na deze tweede stap.
- **Overzicht**: aantal gezinnen, actieve gebruikers (vandaag, 7 en 30 dagen), ouders, kinderen, opa's en oma's,
  leersessies en open tickets.
- **Gezinnen**: lijst met zoeken op naam of e-mail.
- **Supporttickets**: vragen van ouders lezen, beantwoorden en sluiten.

De database (tabellen, beveiliging en functies) staat in de repository `Nestmundo.com-app`, map `supabase/`.
De sessie blijft alleen in het geopende tabblad bewaard.

## Instellingen (Vercel)

| Naam | Waarde |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://pnudjevqmhnqdcarcuor.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | de publishable key (openbaar) |

## Beheerder maken

Een account wordt beheerder met dit commando in de SQL-editor van Supabase (vervang het e-mailadres):

```sql
update public.profiles set platform_role = 'admin'
where id = (select id from auth.users where email = 'jouw@email.nl');
```
