# Test report — Kokoro neural voice integration

## Automated checks performed in this build

- Inline browser JavaScript syntax check: passed.
- Node.js syntax check for the test scripts: passed.
- Daily schedule tests: run with `npm test`.
- Voice integration static assertions: run with `npm test`.
- Confirmed the ElevenLabs API endpoint and voice-design script are no longer referenced by the runtime.
- Confirmed the static runtime still loads `claims.json` and `three.min.js` from the same directory.

## Not yet verified

- Actual model download and inference against Hugging Face from a real browser.
- Actual audio playback on the user's Cloudflare deployment.
- WebGPU and WebAssembly performance on the user's mobile device.
- Per-device audio quality and voice preference between the four British male presets.

These require a real browser/device and network access. The current build does not claim those live checks have passed.


## Neural reliability update

The model relay has automated tests for:
- same-origin model URL rewriting and CORS response headers;
- strict allow-listing of the configured public model path;
- OPTIONS preflight handling.

All nine automated tests pass, including the existing daily-schedule and Kokoro integration tests. These are code-level tests; they do not substitute for a live browser download of the ONNX weights or a mobile performance trace.

## Adapter-selection regression coverage
- Added a test verifying both the voice studio and game request a real WebGPU adapter before selecting the WebGPU backend.
- Added a test verifying the no-adapter path selects WebAssembly directly.
- Latest automated suite: 11/11 passing. Inline JavaScript syntax checks pass.
- Not verified in a live Chrome session on the user's hardware; actual model download and audio playback still require deployment/browser confirmation.


## Voice and animation pass (headless Chromium, SwiftShader WebGL)

Verified:
- 10/10 automated tests pass, including: every spoken line, fixed line and claim has a clip on disk; JS and Python clip hashes agree for ASCII and non-ASCII text; the game has no live neural-model loading.
- Real-clip run in a browser (no mocks): greeting, claim and reaction all played from recorded clips, the browser voice stayed silent, the mouth followed the audio, status read "Recorded professor voice (bm_george, 174 lines)", no page errors.
- Fallback run with `voice/` blocked: the game fell back to the browser voice, said so in the status line, and the mouth still moved.
- Clip quality, measured rather than heard: all 174 clips transcribed by an independent speech recogniser (Whisper base.en) give a median word error of 0% and a mean of 5.6% (most remaining differences are digits written as numerals, or proper nouns); median pitch 145 Hz (adult male range); consistent loudness; no words skipped by the synthesiser.
- Every mood and idle behaviour was rendered and inspected visually.

Not verified:
- **Nobody has listened to the clips.** The sandbox has no speakers, so naturalness, accent and comic timing are unjudged. Please listen and tell me what to change (voice, speed, specific lines).
- Browser-voice fallback with real system voices (it was tested with a mocked speech engine).
- Animation frame rate on real phones (SwiftShader is not representative).

## Audio reliability pass (headless Chromium)
- Autoplay policy forced to require a gesture; every clip delayed 700 ms to imitate a slow connection. Fresh load showed the splash with loading progress; one tap on it played the greeting through a recorded clip (engine `clip`, AudioContext `running`), no page errors. Unit tests: 11/11 pass.
- Not verified: real phones (iOS Safari especially), real GitHub Pages latency, and how it sounds. Please report if any line still misbehaves.

## Sharing, challenges, streaks (headless Chromium)
- Played a daily as player A (6/10): streak shown as 1-day, challenge link copied with score, grid and sanitised name. Fresh browser opened the link: home showed "Joel bxb scored 6/10", duel finished 4/10 with "You 4 - 6 Joel bxb. Joel bxb wins." and both grids, no streak shown for a duel. Link with `s=99`, an `<img>` grid and a `<script>` name: ignored, nothing injected, no page errors.
- Not verified: how WhatsApp/X/Facebook actually render the preview (their crawlers cache and need the deployed URL; use the Facebook Sharing Debugger / X card validator after deploy), multi-day streak continuity across real days, native share sheet on real phones.

## More lectures and humour (headless Chromium + offline ASR)
- 451 clips rendered (33.6 min, 14.2 MB). ASR round-trip: mean WER 5.1%, median 0%; the worst clips are numeral/capitalisation formatting differences, not mispronunciations. One Chichewa clip ("Eya") was heard as "ARS" by an English recogniser; Chichewa pronunciations are approximations and need a human ear (see CHICHEWA_REVIEW.md).
- Played the daily, then an extra Zoology lecture (first claim was a BIRDS claim), then a second extra lecture: result screens, tally ("Lectures attended today: 2"), no challenge button on extra lectures, voice engine `clip` throughout, no page errors. Unit tests 13/13.
- Not verified: how funny it is (humour is a judgement call; read the lines and tell me what to cut), whether British phrasing lands with Malawian students, real-device data use, the Chichewa pronunciations by ear.

## Clock pause and lip-sync accuracy (headless Chromium)
- Started a lecture with voice on: `remaining` stayed at 60.00 for the 3 s he read the claim, `reading` flipped to false at the end of the claim, then the clock ran (59.83 at 3.5 s, 54.1 at 9 s).
- Lip-sync: played one clip with each method and compared the mouth value, frame by frame, with the clip's true loudness curve computed independently in Python. New timeline method: correlation 0.944 at zero lag (best-fit lag +10 ms). Old live-meter method: 0.756 (best-fit lag +25 ms). The headless audio device has almost no output delay, so this shows the method is accurate, not what a phone's Bluetooth or speaker delay will do; the game uses the browser's output timestamp to compensate where available (Safari may not provide it).
- Not verified: how it looks on a real phone, and the browser-voice fallback's sync.

## Offline install and career (headless Chromium)
- Service worker: after a 25 s first visit, 10 shell files and 447 voice clips were cached; with the network switched off the page reloaded, a lecture started and the recorded voice (engine `clip`) still played. Before I added claim readings to the background load, the offline lecture fell back to the browser voice, so that was fixed.
- Career: played a lecture (+6 marks, Fresher), seeded 38 marks and played another: "+6 marks, Diploma", rank-up banner shown, his recorded rank-up line spoken, transcript screen showed all 6 awards (locked) and course accuracy. No page errors. 14 unit tests pass.
- Not verified: the install prompt on a real phone, iOS service-worker behaviour, whether the progression thresholds feel right over weeks of play (they are a first guess), and the humour of the new lines.


## Professor redesign (headless Chromium)
- Screenshots of challenge, stare, awe, sarcastic, laugh, disbelief, folded arms, drumming, peering, head-tilt, disappointed: poses read correctly; no page errors. The stare-then-react chain was checked by stepping the animation (stare, then facepalm, then idle). 19 unit tests pass.
- Not verified: how it looks and feels on a real phone, and whether the new hair and gestures suit your taste. Folded arms look best from the front; the lectern hides the hands for finger tapping.

## Bigger claim bank
- 19 tests pass. Shipped daily versions checked: day 2 is all new claims; 16 consecutive editions use 160 different claims. Headless simulation of 8 extra lectures: 80 distinct claims, max 2 per category. Not verified: how the new clips sound (pronunciations for Berners-Lee, Lovelace, Mansa Musa, Kilimanjaro, Asante, Adwa and others were set by hand).
