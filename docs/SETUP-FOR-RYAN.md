# Getting set up to work on Slipmates (start here, about 20 minutes)

You'll end up with your own copy of the Slipmates code and a Claude that can change it and send the changes
to the owner for approval. You can do all of this from a phone, though a laptop is easier for step 3.
Nothing you do here can change the live site - only the owner can do that, by approving your changes.

## What you need

- A free GitHub account (github.com).
- A paid Claude plan (Pro or higher), signed in at claude.ai - Claude Code needs it.
- The link to the Slipmates repository on GitHub (the owner will send it).

## One-time setup

1. **Make a GitHub account** at github.com and send the owner your username.
2. **Accept the invite.** The owner gives your account access. GitHub emails you an invite - open it and tap
   Accept invitation.
3. **Make your own copy (a "fork").** Open the repository link the owner sent. Tap **Fork** (top right), then
   **Create fork**. You now have your own copy at `your-username/betmates`. This is where your Claude will
   work. If there's no Fork button, tell the owner - it means they need to change one setting.
4. **Connect Claude to GitHub.** Go to claude.ai/code and sign in. When asked, connect your GitHub account
   and allow it to see your fork. Choose **your fork** (`your-username/betmates`) as the project - not the owner's.
5. **Give Claude its first message.** Copy and paste this exactly:

   > Read CLAUDE.md and docs/COLLABORATION.md first and follow them. I'm Ryan, a collaborator on Slipmates, a
   > social betting tracker. Work only in my fork, on a branch named claude/<short-topic>. Never push to
   > master and never merge anything. Run npm install and npm test to check everything works, then tell me
   > what you found and wait for my first task.

6. **Check it worked.** Claude should say the tests pass. If it says anything failed, send the owner a
   screenshot of what it said - don't try to fix it by changing settings.

The app runs with no keys or passwords at all. In "local mode" it keeps everything in your own browser, so
you can try things out freely without touching real users or data. Claude can start it and send you
screenshots so you can see what it built.

## Every time you want a change made

1. **Tell Claude what you want in plain words**, e.g. "On the creator kit page, add a line saying posts must
   include 18+". Say which page or screen if you can. Screenshots help.
2. **Start fresh.** The first thing to say each time: "Update my fork from the owner's master first." That
   stops your copy getting out of date and clashing with the owner's changes.
3. **Check what it did.** Ask Claude to explain what changed and to show you a screenshot.
4. **Ask it to open a pull request** (a "please merge this" request) from your branch to the owner's
   repository. Tell the owner "pull request is up". The owner's Claude checks it and the owner decides
   whether it goes live.
5. **Wait.** Don't ask Claude to merge it yourself, even if it offers. If the owner has questions or
   changes, Claude can update the same pull request.

## What you can't do (on purpose)

- Change the live site, the database, the keys or the Netlify settings. You don't have them and don't need them.
- Merge your own changes. The owner always does that.
- Apply database changes. If your idea needs one, say so in the pull request and the owner handles it.

## If something goes wrong

- Claude says "permission denied" or "can't push": you probably chose the owner's repo instead of your fork
  in step 4. Check, then ask the owner if you're unsure.
- Changes look wrong or you're not sure: ask Claude to stop and message the owner. Nothing is live, so
  nothing is lost.
- Not sure whether a change is safe? Ask the owner before asking Claude to do it.

## Don't need to write code?

You can still help without any of this: use the app, and send ideas and bugs through Account -> **Suggest a change**.
