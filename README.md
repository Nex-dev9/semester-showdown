# Semester Showdown

A semester-long workout game for a few friends. Everyone competes on their own goal, consistency boosts the score, and workouts come in from Hevy.

## Try it on your computer
Needs Node 22. Uses made-up players and no accounts.

```
npm install
DEMO_TODAY=2027-03-10 npm run demo
```
Open http://localhost:3000. Riley is a new player, so you can see the goal setup.

## Put it online
1. **Supabase:** create a project. In the SQL Editor, run `supabase/migrations/0001_init.sql`, then `0002_storage.sql`. Under Authentication > Sign In / Providers, turn off "Allow new users to sign up". The app creates accounts itself, using your group code.
2. **Vercel:** import this repository. Add every variable from `.env.example`, then deploy. Set `APP_URL` to the address Vercel gives you and deploy again.
3. **First account:** open `/join` and use your `SETUP_CODE` as the group code. Settings then shows the code for your friends.
4. **Hevy:** nothing to set up. Players export their workouts in Hevy (Profile > Settings > Export & Import Data) and bring the file in from the + button. No Hevy Pro needed.

   Optional: with Hevy Pro, one person can turn on automatic sync by creating an app at https://developers.hevy.com/apps.
   - Redirect URI: `https://YOUR-APP/api/hevy/callback`
   - Webhook URL: `https://YOUR-APP/api/hevy/webhook`
   - Scopes: `read-workout` and `read-body-measurement`

   Add the client ID and secret in Vercel and deploy again. Each friend taps Connect Hevy in Settings.

5. **Steps:** everyone's device feeds Apple Health, and one iPhone Shortcut sends it here (Settings > Automatic steps). To save friends from building it, build it once with an import question for the key, share its iCloud link, and put that link in `lib/shortcut.ts`.

On iPhone, open the site in Safari and choose Share > Add to Home Screen.

If someone forgets their password, set a new one for them in Supabase under Authentication > Users.

## Changing the rules
Points, booster, targets and passes are in `lib/scoring/rules.ts`. Mini-challenges are in `lib/scoring/challenges.ts`. Semester dates and the daily step goal are columns in the `groups` table. Scores are worked out fresh each time, so a rule change also updates past weeks.

## Checks
```
npm test
npm run typecheck
```
To run the database tests on a real, throwaway Postgres, set `TEST_DATABASE_URL`.
