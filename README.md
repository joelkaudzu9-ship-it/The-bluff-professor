# Bluff Professor

A daily 60-second fact-bluff game starring a custom Three.js professor. Players decide whether ten claims are legitimate or nonsense, with a theatrical professor reacting to their decisions.

## Run locally

This is a static browser game. No API key, database, or Node server is required.

With Node.js installed, from this folder run:

```powershell
npx serve .
```

Open the local URL printed by the command. You can also use another static file server. Do not open `index.html` directly as a `file://` URL because the game loads `claims.json` with `fetch()`.

## Professor voice

The professor's lines are **pre-recorded**: every line he can say (92 reactions, 80 claims, a few fixed lines) is rendered once into a small MP3 in `voice/` and simply played back. There is no model to download, no WebGPU, and no API key at play time, so it behaves the same on every phone.

- Voice: Kokoro v1.0 `bm_george` (British male), rendered locally with sherpa-onnx. Output is about 5 MB in total.
- If a line has no recording (for example you added a line and have not re-rendered), the browser's own speech engine reads it instead. If neither works the captions still show.
- The speaker button mutes the voice; the settings sheet (gear) also controls music and sound effects separately.
- Lip-sync is driven from the audio itself.
- See [VOICE_PROVIDER.md](VOICE_PROVIDER.md) for how to add or change lines and re-record.
## Deploy to Cloudflare Workers Static Assets

The existing static-assets Worker deployment is suitable. The Worker serves the game files; neural speech inference runs in each player's browser.

The public runtime files are:

- `index.html`
- `claims.json`
- `three.min.js`

Use the existing Wrangler configuration and deployment workflow. The `npx wrangler deploy` command deploys the static-assets Worker. The model itself is downloaded from the public model/CDN endpoints when needed and is not bundled into the Worker.

The `.assetsignore` file excludes development notes, tests, and scripts from the public asset upload. Keep it in the repository.

## Tests

```powershell
npm test
```

The automated tests cover the daily schedule and the recorded voice (every spoken line has a clip, JS/Python hashes agree, fallback paths exist). They do not replace testing speech playback on real browsers/devices.

## Project files

- `index.html` — game UI, Three.js professor, gameplay, audio and voice adapters
- `three.min.js` — Three.js runtime
- `claims.json` — claim data
- `generate_claims.py` — claim authoring utility (development only)
- `tests/` — automated checks
- `voice/` — pre-recorded professor voice clips and `manifest.json`
- `tools/render_voice.py` — re-records the voice clips (development only)
- `VOICE_PROVIDER.md` — how the recorded voice works and how to change it
- `CLAIMS_AUDIT.md` — claim review notes
- `CHANGELOG.md` — project changes


## Deployment

The game is a static site. Any static host works (Cloudflare, GitHub Pages, Netlify). With Cloudflare, `wrangler.jsonc` serves the repository root; `.assetsignore` keeps developer files (tests, tools, docs) out of the public site while `voice/` is served. Deploy with `npx wrangler deploy`, or push to GitHub if Cloudflare is connected.

`worker.js` still contains a `/hf/` proxy route that was only needed for the old in-browser neural voice. Nothing uses it any more and it can be removed.

## Anonymous suggestion box

The end-of-lecture and home screens have a "Tell the professor what you think (anonymous)" button. It posts one message to the Worker (`/api/feedback`), which stores only the text (max 1000 characters) in a KV namespace. No name, IP or device details are stored; a hashed IP lives for 60 seconds to stop floods, and a hidden honeypot field drops bots.

Set-up (once, from a machine with Node):
1. `npx wrangler deploy` (Wrangler creates the `FEEDBACK` KV namespace automatically).
2. `npx wrangler secret put ADMIN_KEY` and choose a long passphrase.
3. Read messages at `https://<your-worker>.workers.dev/inbox` (enter the passphrase; you can delete messages there).
4. The game on GitHub Pages needs the full address: set `const FEEDBACK_URL = 'https://<your-worker>.workers.dev/api/feedback';` near the top of the feedback section in `index.html` and push. Until then the button stays hidden on GitHub Pages (it works as-is when the game is served by the Worker).
