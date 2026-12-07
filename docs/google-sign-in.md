# Google sign-in setup (one-off, free)

The code is in (`Continue with Google` on the sign-up page, plus a "one last
step" screen that collects name + date of birth + terms so the 18+ gate still
applies). It does nothing until Google and Supabase are configured:

## 1. Google Cloud (console.cloud.google.com)
1. Create a project (any name, e.g. "Slipmates").
2. **APIs & Services -> OAuth consent screen**: User type **External**. App name
   "Slipmates", your email as support + developer contact. Save. Then **Publish
   app** (otherwise only listed "test users" can sign in).
3. **APIs & Services -> Credentials -> Create credentials -> OAuth client ID**:
   - Application type: **Web application**
   - Authorised JavaScript origins: `https://betmates-app.netlify.app`
   - Authorised redirect URIs: `https://<your-project-ref>.supabase.co/auth/v1/callback`
     (project ref = the part before `.supabase.co` in `VITE_SUPABASE_URL`)
4. Copy the **Client ID** and **Client secret**. The secret is a secret - paste it
   only into Supabase, never into chat, a commit, or an env var in the repo.

## 2. Supabase (supabase.com -> your project)
1. **Authentication -> Sign In / Providers -> Google**: enable, paste Client ID
   and Client secret, save.
2. **Authentication -> URL Configuration**: set **Site URL** to
   `https://betmates-app.netlify.app` and add it (and `https://betmates-app.netlify.app/**`)
   to **Redirect URLs**.

## 3. Turn the button on
The button is hidden until you set `VITE_GOOGLE_SIGNIN=true` in the Netlify site's
environment variables and redeploy (it's a build-time flag).

## 4. Test
Open the live site in a private tab -> **Continue with Google** -> pick an
account -> "One last step" (name, date of birth, terms) -> you're in.

Changing domain later? Add the new origin in Google and the new Site URL /
redirect in Supabase.
