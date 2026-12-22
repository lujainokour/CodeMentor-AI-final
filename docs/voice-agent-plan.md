# Voice agent for blind students — plan (resume from here)

## Spec (lujain, 2026-12-20)
- First entry (onboarding, once, saved on account): **Regular student / Blind or low vision / Special needs** + interaction language.
- Blind: **full-screen live voice call** (like ChatGPT voice). No record buttons. The assistant greets, asks "where do you want to go?", and **acts inside the site** by voice: open lessons/exercises, read/write/run code, submit, read progress. Site only, not the whole PC.
- Must be free (student, no budget), proven, high precision, natural Arabic voice.

## Decision
- **Gemini Live API, model `gemini-4-live`** (verified Arabic, first audio 1.9 s, no free RPD cap listed; `gemini-live-1` also works, free RPD 20) (GA, free tier "Free of charge"; free limits RPM 5, RPD 20, 5 concurrent sessions). Arabic supported.
  - Key: existing user-secret `Gemini:ApiKey` (free AI Studio key).
  - Free-tier content may be used by Google to improve products. Say so in the consent text.
- **Verified 2026-12-20** with `scratchpad/gemini-live-probe.mjs`:
  - `POST v1beta/auth_tokens` → `{name}`.
  - WebSocket `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=<name>` → setupComplete in 1.1 s.
  - Arabic audio reply starts after 1.5 s, and the reply transcript is correct.
- **Fallback when there is no key or Gemini fails:** the existing local mode in `live-voice.js` (Whisper turbo GPU + browser TTS).

## Protocol
- Setup: `{setup:{model:"models/gemini-live-1", generationConfig:{responseModalities:["AUDIO"], speechConfig:{languageCode:"ar-XA"|"en-US"}}, systemInstruction:{parts:[{text}]}, tools:[{functionDeclarations:[...]}], inputAudioTranscription:{}, outputAudioTranscription:{}, contextWindowCompression:{slidingWindow:{}}, sessionResumption:{}}}`
- Mic: `realtimeInput.audio {data: base64 PCM16 16 kHz, mimeType:"audio/pcm;rate=16000"}`.
- Out: `serverContent.modelTurn.parts[].inlineData` is PCM16 at 24 kHz. Also handle `interrupted` (stop playback), `turnComplete`, `inputTranscription`, and `outputTranscription`.
- Tools: `toolCall.functionCalls[{id,name,args}]`, answered with `{toolResponse:{functionResponses:[{id,name,response}]}}`.
- Sessions last 15 min of audio. Resume with the `sessionResumptionUpdate.newHandle` handle, within 1 h, so the session survives page navigation (store the handle in sessionStorage).

## Build steps
1. Server: `POST /api/accessibility/voice/session` (student, CSRF, rate-limited) mints the token. The key never goes to the browser. `GET .../status` → `{provider:"gemini"|"local"}`. CSP connect-src gets `wss://generativelanguage.googleapis.com`.
2. Onboarding: a 3-way learning style. `blind` → accessible + narrationEnabled. `special` → accessible without live voice.
3. `wwwroot/js/voice-agent.js`: a full-screen overlay (maroon design), Web Audio 16 kHz capture with a worklet, 24 kHz playback queue, barge-in, and Escape to mute.
4. Tools mapped to site actions:
   - `navigate(page)`: dashboard / learning path / lesson / workspace / progress.
   - `list_lessons`, `open_lesson(title)`.
   - `get_page`: lesson text, code, output.
   - `set_code(code)`, `insert_text`, `go_to_line`, `run_code`, `submit`.
   - `get_progress`.
5. Verify: the probe with Arabic WAV, browser UI (built-in pane, mic stubbed), and unit tests for the tool mapping. lujain then tests the mic in Chrome.

## Already done (keep)
- Local live mode: `live-voice.js`, VAD, commands, tests (`tools/live-voice.test.cjs`).
- The onboarding 2-way question in `learning-style.js`.
- `RealtimeVoice.cs` + `ApiVoiceController.cs` (an OpenAI variant, now being switched to Gemini).
- In voice mode the tutor answers from retrieval.

## Status 2026-12-20 (evening)
- DONE and verified in real headless Chrome with real Gemini (`scratchpad/voice-e2e.cjs`):
  - onboarding 3-way choice;
  - the call screen greets in Jordanian Arabic and asks where to go;
  - "open the variables lesson" → `open_lesson` opens the right lesson;
  - "open the first exercise, write print(5), run it" → workspace `student-profile`, code `print(5)`, output `5`.
- Files: `wwwroot/js/voice-agent.js`, `Accessibility/RealtimeVoice.cs` (Gemini token + instructions), `Controllers/ApiVoiceController.cs`, CSS in `speech-learning.css`.
  - CSP allows `wss://generativelanguage.googleapis.com`.
  - X-Frame-Options is now SAMEORIGIN, so the site can run in a frame under the call.
- Tests: .NET 257 pass; Node 52 pass (`tools/voice-agent.test.cjs`).
- Left: lujain's real mic test in Chrome; the NVDA walkthrough; the free tier's daily caps.
