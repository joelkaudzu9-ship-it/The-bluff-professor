# Change log

## More Chichewa, and 48 more claims

- **Chichewa:** about one professor line in three now carries Chichewa (was one in eight), never twice in a row. 40 new lines in the greeting, right-answer, wrong-answer and goodbye groups use common words (bodza, zoona, mwachita bwino, mayeso, aphunzitsi, ophunzira, tiyeni, palibe vuto and more), each glossed in English inside the sentence. Every word is listed in `CHICHEWA_REVIEW.md` for you to check: I am not a Chichewa speaker and have not heard how they sound.
- **48 new sourced claims** (Malawi and Africa; medicine and biology), bank now 238 (125 true, 113 false). 790 clips, 26 MB (size guard raised to 30 MB). Tomorrow's daily is built from the new claims first.
- Note: a first visit now downloads a lot; a lite mode is a good next step.

## Downloadable certificate

- From the transcript screen, once you reach Diploma (40 marks), you can type a name and download a certificate for your highest rank as a 1080x1350 PNG (a Share button also appears on phones that can share files). It shows your name, claims judged, accuracy, lectures, the rank and a rank-specific line from the professor, a wax seal and signature. Drawn on a canvas on the player's own device; nothing is uploaded.
- It is deliberately a joke certificate ("Not a real qualification") from a made-up "Academy of Doubtful Facts", so it cannot be mistaken for a real university document. Verified the PNG in headless Chromium (download works, correct size); not yet on a real phone, where fonts and the share sheet may differ.

## League programmes

- Programme list now follows KUHeS undergraduate degrees: Medicine, Dentistry, Pharmacy, Medical Laboratory Sciences, Biomedical Sciences, Physiotherapy, Occupational Therapy, Nutrition and Dietetics, Nursing and Midwifery (all nursing and midwifery variants merged), Health Management, Other. The list came from a second-hand summary, so please check it against the KUHeS site; entries that look postgraduate were left out. Edit `DEPTS` in `worker.js` to change it.

## Anatomy course fixed (from a player's suggestion)

- **Bug:** since the "two per category" rule, picking a course gave only two claims from it and the rest from other topics. Now a chosen course always fills first with its own claims (a multi-topic course like Zoology allows up to four per topic); off-topic claims are used only if the course runs out. Simulated four lectures per course: Anatomy, Zoology and History and Culture were 40 of 40 on topic.
- **26 new anatomy and physiology claims** (bones, heart, lungs, brain, digestion, kidneys, senses, skin, hormones), each checked against a fetched source page; bank is now 190 (101 true, 89 false). Clips rendered (702 clips, 22.9 MB).
- Tomorrow's daily is made of the new claims first (new pool version, day 3).
- Thin courses: Technology has 23 claims and Space and Science 27, so repeats come sooner there; the Anatomy course still contains some older health-myth claims (sugar, colds) alongside real anatomy.

## Campus League (phase 1)

- Optional: pick a nickname (not a real name) and a programme to join. Everyone else stays anonymous and the core game is unchanged.
- Only the daily lecture counts (same ten claims for everyone). Points are the sum of daily scores Monday to Sunday (UTC). Screens: this week's top 10, your rank and today's score, programmes ranked by average points per player (fair to small programmes), a hall of fame of past weekly winners, and a one-line "verdict" from the professor.
- Server checks: one score per device per day, 0 to 10, today only, and a daily lecture must have been started at least 20 seconds earlier; unique nicknames, a basic clean-language filter, 5000-player cap. Device ids never leave the server.
- Not tamper-proof: the claims are still in the browser, so a determined cheater can fake a score. It is labelled "bragging rights" on the page. Server-side answer checking is phase 2.
- Moderation: `/inbox` lists league players with a Remove button (deletes the player and their scores).
- Programme list is a placeholder (Medicine, Dentistry, Pharmacy, Physiotherapy, Nursing, Public Health, Biomedical Sciences, Other) in `DEPTS` in `worker.js`; the league is called "Campus League" (`LEAGUE_NAME` in `index.html`) until you have permission to use the university's name.
- Tested with real SQL (node:sqlite) and a headless browser with a mocked board. Not tested on live Cloudflare or with real players.

## Nicer /inbox page

- The private page now looks like the game: stat tiles (playing now, today, 7 days, ever, came back), lecture counts, a 14-day devices bar chart, finished lectures by type, countries with flags and names, and suggestions as cards with a Delete button. Works on phones.

## Anonymous play counts

- The game now sends a tiny background ping (opened, lecture started, lecture finished) with a random device id made on the phone, the lecture type, the score and the country. Sent 1.5 s after the event with `sendBeacon`, never waited for, errors ignored, so it cannot slow or interrupt play. Nothing is sent unless the feedback endpoint is configured.
- `/inbox` now starts with a stats section: playing in the last 5 minutes, devices today / 7 days / ever, players who came back on another day, opens/started/finished, the last 14 days, average score by lecture type, top countries, busiest hours.
- Stored in a Cloudflare D1 database (`DB`, created automatically on deploy). It cannot say *who* is playing: no names or accounts. One person on two phones counts twice.
- Tested the real SQL with node:sqlite and a headless browser (pings seen, no page errors). Not tested against real D1.

## Anonymous suggestion box

- New "Tell the professor what you think (anonymous)" screen (on the home and end-of-lecture screens): one text box, 1000 characters, no name or account. Drafts survive an accidental back-tap; failures keep the text so nothing is lost.
- Worker: `POST /api/feedback` stores the text only (KV), with a 60-second per-sender cooldown (hashed IP, expires), a honeypot field, and CORS limited to your GitHub Pages site. `/inbox` is a passphrase-protected page to read and delete messages (`ADMIN_KEY` secret).
- **Live after deploy:** Worker deployed at the-bluff-professor.joelkaudzu9.workers.dev; `FEEDBACK_URL` points to it. Still to do by hand: set the `ADMIN_KEY` secret. Not tested against real Cloudflare from here.

## The daily lecture is shuffled for every player

- The ten daily claims are still the same for everyone (so challenges stay fair), but each play now meets them in its own random order. Results are stored and shared in the common order, so challenge grids and friend comparisons still line up; unanswered claims show as blank squares.
- Checked in headless Chromium: same ten claims, different order on each start, saved result in the shared order. I did not make the daily skip claims you have already heard, because that would make everyone's lecture different and break challenges; extra lectures already avoid heard claims.

## Twice the claims; far fewer repeats

- **84 new sourced claims** (bank 80 to 164; 88 true, 76 false), each checked against a page that was actually opened. Voice clips rendered for all of them (676 clips, 22 MB).
- **Daily lecture:** from tomorrow (day 2) the first edition is made only of new claims, then the daily rotation runs through all 164 with no repeats (16 days per cycle, was 8). Past editions are unchanged.
- **Extra lectures:** unheard claims first; once everything has been heard, the claim heard longest ago returns first (before it was random among the heard). No more than two from one category per lecture, and the question order is shuffled. Simulated 8 lectures in a row: 80 different claims, none repeated.
- Honest limit: with 164 claims a player who plays a lot will still see repeats after about 16 lectures. More sourced claims are the real fix.

## A more memorable professor

- **Hair:** the cloud of white balls is gone. He now has a silver, side-parted style: a swept fringe of individual locks, wings over the ears, an untidy crown and a darker nape, so the silhouette reads as a person rather than a cotton ball.
- **Face:** bigger eyes and spectacle rims, bushier two-tone eyebrows that travel further, a resting smirk (one brow slightly higher, smile tilted) so the sarcasm shows before he speaks, and curled moustache tips.
- **Clothes:** collar points, notched lapels, a pocket handkerchief and gold buttons. The bow tie stays.
- **Signature gesture:** when he finishes reading a claim he leans toward the screen and raises a wagging finger at you, with one brow cocked ("challenge").
- **Pause before judgement:** wrong answers now get a half-second of dead-still staring before he reacts; a streak or a right answer gets a shorter beat. A perfect 10/10 gets a slow, genuinely stunned, respectful reaction ("awe") instead of the laugh.
- **Silently judging you while the clock runs:** while you think he now cycles through checking his watch, folding his arms, drumming on the lectern, peering over his spectacles, tilting his head to examine you, and stroking his chin.
- Three explicit states (Idle, Teaching, Reaction) are now queryable (`Prof.state`) and he moves between them through the stare rather than snapping.
- Verified in headless Chromium with screenshots at 2x/3x phone resolution; the lower body is hidden behind the lectern, so folded arms and finger drumming are only partly visible. Not verified on a real phone, and the `og.png` share image still shows the old look.

## Funnier, more varied welcomes

- **82 new welcome and introduction lines** (library now 510 lines, 592 clips): about 28 new general greetings, 12 morning, 8 evening, 6 Chichewa-seasoned, six each for Monday, Friday and weekends, and 10 new "first claim" introductions. Self-introductions as "Professor Bluff", tea, cobwebs, the class representative, the skeleton in the corner.
- **Day-of-the-week greetings** appear about one visit in three on Mondays, Fridays and weekends.
- **He no longer repeats himself between visits:** recently used lines per group are remembered on the device (up to 16 per group), on top of the in-session memory.
- **Varied tagline** under the title on the home screen (seven versions).
- Voice folder is now 19.8 MB; the game still downloads only the essential part before entry and caches the rest as it goes.

## Sharper professor on phones; voice-lab link removed

- **The "mosaic" look on phones:** the 3D canvas was drawn at 1x on a 3x phone screen (and my automatic quality drop could push it lower), without edge smoothing, then stretched, so he looked blocky. Phones now draw at up to 2x with antialiasing, and the automatic downgrade never goes below 1.25x. Measured on an emulated 390x844 3x phone: canvas 390x421 px before, 780x843 px after, with smooth edges.
- Removed the "Audition the professor's voice" link and the unused `voice-lab.html` page.

## Entry waits for the voice; calmer audio on phones

- **The entry button stays disabled until the essential voice is downloaded:** today's ten claim readings, his greeting, and a first pass of his comments (about 100 clips, 3 MB; about 60 clips on mobile data). It shows a percentage. The rest keeps downloading in the background. If the network is very slow it opens after 25 s with a note instead of blocking forever. A tap on the unready screen does nothing (it no longer counts as the audio-unlocking tap).
- **Phone audio noise (reported: smooth on desktop, noisy on phone).** Likely causes fixed, not confirmed on a real phone: the audio context now asks the phone for a larger buffer (`latencyHint: 'playback'`; the small default buffer crackles when the phone is also drawing the 3D scene); the browser's default aggressive compressor was replaced by a gentle limiter with an 80 Hz high-pass (tiny speakers distort on bass); voice clips now go through the same limiter instead of straight to the speaker, so voice plus music cannot clip; music is quieter on touch devices; and if the phone cannot keep up, the 3D picture drops its pixel count automatically (up to three steps) to free the processor.

## Offline install and a professor who remembers you

- **Installable and offline.** Added a web app manifest, icons and a service worker (`sw.js`). After the first visit the game and every voice clip it has fetched are saved on the phone, so repeat visits use no data and work offline. Home shows "Install on your phone" where the browser allows it (iPhone: Share, then Add to Home Screen). Updates arrive on the next online visit (pages and data are fetched network-first). Background loading now also fetches the claim readings (today's ten first), which offline play needed.
- **Career progression.** Every correct answer earns a mark. Ranks: Fresher, Diploma (40), Degree (120), Honours (260), Masters (450), Doctorate (700), Professor Emeritus (1000). The result screen shows marks gained, a progress bar and rank-ups; "My transcript" on home shows rank, accuracy, lectures, best streak, accuracy by course and six awards (First Class, Front Row Menace, Teacher's Pet, Subject Master, Supplementary Candidate, Marathon Scholar). Everything is stored on the device.
- **He remembers you.** With a fair sample (8+ claims), he teases you about a weak course and grudgingly praises a strong one; welcomes back a daily streak or a long absence; and announces rank-ups and awards in his own voice. 59 new recorded lines (library now 428 lines, 510 clips, 16.5 MB).

## Clock only runs while you think

- The clock now also stops from the moment you answer until the next claim appears (reading the explanation, tapping Next). It runs only while you are thinking and responding. The timer pill dims and shows "paused" whenever it is held. Test: 3.1 s of thinking cost 3.1 s; 10 s on the answer screen cost 0.00 s.

## Clock waits for his whole line

- The clock now also waits through his funny comment after the claim, and through his reaction after you answer, not just the claim itself. The safety cap is 15 s per line. Test: held at 60.00 through a 8 s claim-plus-comment, and held at 59.32 through the 6 s reaction, resuming only when he stopped.

## Clock waits while he reads; tighter lip-sync

- **The 60-second clock now pauses while the professor reads a claim aloud**, so listening never costs time. It resumes when the claim has been read (before his comment), the timer pill dims and shows "listening", and the pause is capped at 9 s so a stalled voice can never freeze the game. Response-time reactions ("fast and wrong") now measure from the end of the reading. Muted professor means no pause.
- **More accurate lip-sync for recorded clips.** The mouth used to react to a live loudness meter a few frames after each sound. It now analyses each clip once (loudness and hissiness every 10 ms) and places the mouth on the moment each sound is actually heard, using the audio output clock where the browser provides it, with the lips leading the sound by about 30 ms. Measured against the clip's true loudness curve in headless Chromium: correlation 0.94 at zero lag, versus 0.76 for the old method. Browser-voice fallback lip-sync is unchanged.

## Unlimited lectures, hidden greeting, "lecture theatre"

- The home screen now always offers lectures. After today's shared lecture it no longer jumps to a locked result screen: "Attend a lecture" starts a fresh random lecture, and "Today's lecture result" is a separate button. Attend as many as you like.
- Extra lectures are drawn at random from the whole claim bank (unseen claims first, course optional). Only the daily lecture is fixed, so everyone, and every challenge link, gets the same ten.
- The professor's first words are hidden behind the entry screen and only appear once you step in.
- "Enter the lecture hall" is now "Enter the lecture theatre".

## More lectures, far more humour

- **Several lectures a day.** The shared daily lecture stays (it carries the streak and the challenge links). After it, "Another lecture" starts an unlimited extra lecture, or pick a course (Zoology, Space and Science, Anatomy, Technology, History and Culture). Extra lectures prefer claims you have not seen yet (tracked on your device), and the professor comments on how many you have attended ("A third lecture. At this point you are not a student, you are a fixture."). Lectures attended today is shown on home and result screens. Extra lectures never change the daily result or streak.
- **Humour library: 92 -> 369 lines** (451 clips with the claims). New material covers campus life (class representatives, group assignments, supplementary exams, timetables, rumours faster than email, the group chat), premed and medical-student confidence, sharper wrong/right reactions, streak and end-of-lecture lines, and rare surprise asides (about 1 reaction in 16).
- **Category quips:** wrong and right answers on human-body claims trigger premed jokes.
- **Chichewa seasoning:** about 1 line in 8 in greetings, right/wrong and end lines, with the professor as a slightly clumsy British learner (the joke is on him). Only a handful of words I am confident of; see `CHICHEWA_REVIEW.md`. Delete the `*Ny` keys to remove it.
- **Bug fixed:** streak and wrong-run reactions glued extra sentences onto recorded lines, so those combined sentences had no recording and fell back to the browser voice. They are now ordinary recorded lines.
- **Lighter on mobile data:** the voice folder grew to 14.2 MB, so background loading now fetches one line from every group first (variety early), caps at 70 clips on cellular/3G, skips entirely on Data Saver, and picks already-downloaded lines first on slow connections.

## Sharing, challenges, streaks

- **Link previews:** added Open Graph and Twitter card tags plus a 1200x630 `og.png` (the real 3D professor), so pasted links show a picture and title in WhatsApp, Messenger, X and similar. Also added a PNG `apple-touch-icon.png` (iOS ignores SVG icons). The og tags use the GitHub Pages URL; change them if you move to a custom domain.
- **Challenge links now carry the score:** `#challenge=<day>&s=<score>&g=<answers>&n=<name>`. A friend sees "Joel scored 6/10. Can you beat it?", plays the same ten claims, and gets "You 4 - 6 Joel" with both answer grids. All link parameters are validated; the name is stripped to letters, digits and basic punctuation and shown as plain text.
- Optional name field on the daily result screen (stored locally) so links say who sent them.
- **Daily streak:** counts consecutive UTC days of the daily lecture, shown on the result screen, on home ("do not let him break it"), and in the share text. Duels and practice do not count.
- Previews cannot show the sender's score; that needs a server. The preview is one static card.

## Captions in sync, single tap gate

- The professor's comment ("Well? Legit or nonsense?") used to appear while he was still reading the claim. The bubble now stays at "…" while he reads, and the comment types in only when his voice starts it (also with the browser-voice fallback).
- Removed the separate "Tap anywhere to hear the professor" chip. The "Enter the lecture theatre" tap is the only tap: it unlocks sound and starts the greeting.

## Audio reliability pass

**Fixed** (reported: clips mostly not playing, greeting silent, "slow to load" fallback)
- One shared AudioContext. Clips used a second context that a tap never unlocked, so they could play into silence. They now use the game's context, unlocked on the first tap (including an iOS silent-buffer unlock).
- Downloads no longer swamp the line being played: clips load 4 at a time from page load (greetings first), are kept in memory, and retry up to 3 times. Previously about 90 fetches started at once after the first tap.
- Browser-voice fallback now waits 7 s (was 1.8 s) and the settings status shows the real error if there is one.
- New "Enter the lecture theatre" splash. Browsers forbid all sound before a tap, so the tap is the front door: the professor's greeting plays the moment you tap it, with voice-loading progress shown. If the browser already counts the visit as interacted-with, there is no splash and the greeting plays on load.

## Voice and animation pass

**Fixed**
- Startup crash: `mobileGPU` was declared inside a `try` block but used after it, so `Scene3D.init` threw on every device and the game never reached the home screen (no professor, no voice).
- The first spoken line no longer waits on a ~90 MB neural download. The browser voice speaks immediately; the neural voice upgrades silently in the background.
- Speech now waits for a user gesture with a visible "Tap anywhere to hear the professor" chip, instead of failing silently in Chrome and Safari.
- The 60-second clock now pauses while the settings sheet is open.

**Voice (revised: recorded, not live)**
- The professor's lines are now pre-recorded MP3s in `voice/` (174 clips, about 11.6 minutes, 4.9 MB), rendered once with Kokoro v1.0 `bm_george` by `tools/render_voice.py`. No model download, WebGPU or API key at play time. The live in-browser neural voice and its settings were removed.
- Playback: fetch, decode, play with lip-sync from the audio, music ducks under speech. The next claim is warmed in the background and reactions are cached gently after the first tap.
- Fallback: any line without a clip is read by the browser voice (ranked to prefer British male voices, sentence-chunked with pauses); if that is unavailable, captions only. A watchdog reports when the browser accepts speech but makes no sound.
- Pronunciation safety net: the renderer derives missing inflections from base words and refuses to render if any word has no pronunciation (sherpa-onnx otherwise silently drops words).
- Settings sheet (gear): professor voice on/off (mute), status line, "Hear the professor", music and sound-effects toggles.
- `npm test` fails if any spoken line has no recorded clip.

**Animation**
- Spring-driven pose system with overshoot instead of simple damping.
- Real eyelids (blinks, double blinks, half-lidded sarcasm), bushier independent eyebrows, teeth, and fingered hands (curl, pointing, wrist roll, finger drumming).
- Eye contact with micro-saccades, thoughtful glances away, and gaze that follows the pointer and the card you drag.
- Speech-synced gesture beats (open palm, chop, point, flick, lift).
- Idle behaviours: adjusts glasses, consults notes, checks watch, strokes chin, clears throat, scans the room, tugs lapel.
- New or rebuilt moods: welcome, present, wait, impressed, disappointed, disbelief, facepalm, laugh, sarcastic, shrug, final. Wrong answers now pick from several reactions.

## Premium transformation build

- Preserved the original custom Three.js professor, lecture-theatre scene, procedural animation, and audio engine.
- Added distinct professor performances for waiting, disappointment, laughter, sarcasm, and the final verdict; added an impatient idle beat during unanswered claims.
- Improved stage lighting, dark-academia palette, typography, claim-card treatment, dialogue bubble, buttons, result screen, and responsive mobile spacing.
- Added an intelligible speech layer that prefers British English voices where available, with an independent professor-voice toggle and the original procedural voice fallback.
- Added a voice-provider adapter seam so a server-backed neural TTS provider can be integrated without changing gameplay code. No neural provider or API key is configured.
- Split professor voice, music, and sound effects into independent controls.
- Added a real 60-second countdown, animated time bar, final-ten-second warning, and timeout result handling.
- Added deterministic UTC daily editions, category- and difficulty-balanced claim selection, eight non-repeating editions in the initial 80-claim pool, versioned future pool expansion, and reproducible challenge links.
- Added pre-launch preview handling so the official first edition does not get consumed before 12 December 2026 UTC.
- Expanded the fact bank from 40 to 80 unique claims, with source references, category labels, and difficulty values on all 80.
- Added claim source links to the answer explanation.
- Added a branded PNG result card, native file sharing where supported, download fallback, and copyable challenge links.
- Improved swipe cancellation handling so a cancelled pointer gesture cannot accidentally submit an answer.
- Updated the optional fact-generation script to validate verdict types, keep HTTPS sources, write category/difficulty metadata, and use the current configurable model default.
- Added README, voice-provider integration notes, claim-source audit, and automated daily-schedule test.


## Neural voice integration

- Added a secure Node.js same-origin backend for ElevenLabs text-to-speech.
- Added a custom professor voice-design workflow that generates three candidate previews and can create the selected voice in the user's ElevenLabs account.
- Added timestamped audio playback and character-alignment-driven professor mouth animation.
- Kept browser speech and the original procedural voice as automatic fallbacks.
- Added environment-based secret configuration, hidden-file protections, request-size validation and per-IP voice request throttling.
- Added setup and deployment instructions. Live neural generation still requires the user's ElevenLabs API key and a selected voice ID.

## 1.1.0 — Browser-local neural professor voice

- Replaced the ElevenLabs API/backend integration with Kokoro-82M through `kokoro-js`.
- Added British male preset selection, defaulting to `bm_george`.
- Added WebGPU-first inference with WebAssembly fallback.
- Added audio-envelope-driven mouth movement using the actual generated audio.
- Kept browser speech as a graceful fallback if neural inference cannot initialise.
- Removed the ElevenLabs server, API-key setup, and paid-plan voice-design script.
- Kept the game deployable as static assets on the existing Cloudflare Worker.


## Neural voice model-loading fix

- Corrected the Hugging Face model ID to `onnx-community/Kokoro-82M-ONNX`, matching the upstream Kokoro.js usage example.
- Applied consistently to the game and voice studio to prevent repeated missing-file requests for the previous model path.


## Neural voice reliability and performance

- Added a same-origin Cloudflare Worker model relay for the public Kokoro model, with restricted paths, range support, and explicit CORS response headers.
- Added page descriptions and SVG/ICO favicons.
- Reduced 3D rendering cost on mobile through lower pixel ratio, lower shadow resolution, and a 30 FPS render cap; desktop rendering is capped at 45 FPS.
- Paused the animation loop while the page is hidden and avoided redundant camera projection updates.
- Kept Kokoro and its ONNX dependencies lazy-loaded until the neural voice is first requested.


## Proxy URL correction
- Fixed the browser-side Kokoro asset rewrite to change the request origin to the deployed Cloudflare Worker as well as prefixing `/hf`.
- Previously only the pathname changed, leaving the hostname as `huggingface.co`; the browser therefore requested `huggingface.co/hf/...` and bypassed the Worker.
- Added a regression test covering both the game and voice studio fetch wrappers.

### WebGPU adapter preflight
- Check `navigator.gpu.requestAdapter()` before attempting WebGPU.
- If Chrome exposes WebGPU but cannot provide a GPU adapter, select Kokoro's documented WebAssembly backend directly instead of starting a doomed GPU session.
- Keep a WASM fallback if GPU model initialisation fails after a usable adapter is detected.
- Apply the same backend selection in the voice studio and game.


## Voice asset path compatibility
- Fixed Kokoro's legacy `Kokoro-82M-v1.0-ONNX/voices/*.bin` requests: browser fetch interception now routes them through the same-origin Worker and maps them to the verified `Kokoro-82M-ONNX` repository.
- Added matching normalization inside the Worker and a regression test for `bm_george.bin`.
