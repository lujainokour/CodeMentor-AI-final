# Accessible Learning — verification 2026-12-20

## Completed (tested)
- **Baseline before changes:** full .NET suite 245 passed, Node suite 36 passed.
- **STT on local Whisper (no API key):** Whisper.net 1.9.6 in `src/CodeMentorAI.Mvc/AI/whisper/` (git-ignored). `Speech:Provider` defaults to `local`; OpenAI stays available as an option. The browser sends 16 kHz mono WAV; the server validates the WAV header, runs one transcription at a time and does not store audio.
  - This machine uses `ggml-large-v3-turbo-q5_0.bin` on the RTX 3070 through Vulkan (`Speech:LocalModelPath`, `Speech:GpuDevice=1` in user-secrets; device 0 is the Intel iGPU). The model is warmed up at startup: about 0.6 s per sentence (CPU took about 12 s; CUDA 12 fell back to CPU with driver 528.92).
  - Guards: silent audio is rejected as `no_speech` (422) instead of being sent to Whisper, quiet audio is normalised, and repetition loops (Whisper hallucinations) are rejected.
  - The user's real voice through Chrome was transcribed correctly in English and Arabic.
- **Microphone:** the first recording was pure silence (peak 0.000). The default Realtek capture device was muted; it was unmuted and set to 100 %, and microphone privacy access was allowed. The next recording had peak 0.36.
- **Voices:** English Windows voices (David, Mark, Zira) installed next to Hoda (Arabic).
- **Voice command fix:** Whisper's trailing period/question mark no longer blocks complete commands.
- **TTS fixes:** empty text announces "Nothing to read yet."; English-only text prefers an English voice; playback errors are announced.
- **NVDA 2026.3.2** installed silently at `C:\Program Files\NVDA`.

## Live voice conversation (new)
- **Choice at the start:** the onboarding page (shown right after sign-up) asks "How do you want to learn?" (Standard / Voice conversation) and the interaction language (Arabic / English) once. The answer is saved on the account through the existing preferences API (`learningMode=accessible`, `narrationEnabled=true`) and can be changed in the Learning & accessibility dialog (new "Live voice conversation" checkbox). On the first visit the question heading gets focus, so a screen reader reads it first. Verified in the browser: saved as accessible + Arabic + narration on.
- **Hands-free (`wwwroot/js/live-voice.js`, `live-voice-worklet.js`):** no record or stop buttons. After one key press or the Start button (browsers require a gesture before microphone and speech), the microphone listens continuously. An adaptive energy VAD finds the start and end of each sentence (0.8 s of silence ends it, 300 ms pre-roll, clicks and coughs discarded, steady background noise learned as the floor). The sentence goes to local Whisper and the reply is spoken.
- **Screen-reader rules:** short tones for state changes instead of spoken status; listening pauses while the voice speaks (half-duplex, plus browser echo cancellation); Escape stops the voice at once; Alt+Shift+M pauses or resumes the microphone; sound right after a key press is ignored (keyboard noise, NVDA speaking); a transcript that repeats the page text right after keyboard use is treated as NVDA echo and ignored; the conversation log is not a live region, so NVDA does not read the reply twice.
- **Voice commands run at once:** read the lesson / code / output, describe the line, go to line N (digits or number words), insert a symbol, run the code (then reads the output, or the run result such as "Runtime error"), repeat, help, stop listening. Everything else is a question for the tutor. A typed question box is kept as a fallback.
- **Tutor in voice mode:** answers come from the retrieved lesson content directly (the most accurate answer, 13–130 ms). Measured on the same questions: the fine-tuned ONNX model took 4–12 s and gave some wrong explanations; Ollama qwen2.5 on the GPU took 0.5–2.9 s, but every answer failed the existing grounding check and was replaced anyway. Ollama stays as an optional, loopback-only writer (`Assistant:Llm:Backend=ollama`) and is not turned on. Typed chat is unchanged.
- **Limits:** with the local provider the speech limit is 120 requests per 15 minutes per student (10 with a paid provider, as before).
- **Checks:** Node 49 passed (10 new for VAD, resampler, commands, spoken text, echo), .NET 257 passed. In the browser: question → spoken answer in Hoda's voice; "اقرأ الكود", "روح على السطر 2" (caret moved), "كرر" work; a refused microphone gives a clear spoken message. Pipeline probe: two recorded sentences separated by silence and noise were found as two utterances and transcribed in 0.6–0.9 s.

## Not yet verified (needs a person)
- Live voice with a real microphone in Chrome/Edge (the built-in browser pane blocks microphones).
- NVDA walkthrough with live voice on.
- **Python Run "Runtime error":** happens only in the Claude app's built-in browser pane, which blocks every request from the runner's sandboxed frame. In real Chrome (headless, same app, same student) the sandboxed runner returned `print(1+1)` → `2`. No code change was needed; a trial CSP change made no difference and was reverted.
- C# remote runner: needs a separate HTTPS Judge0-compatible host with .NET 10, URL + X-Auth-Token. Student code is never run on the app host.

## State left behind
- QA student `qa.student1@example.test`: Accessible + Arabic + live voice on (revision 2).
- App running on http://localhost:5198.

No backup edits, no push. Existing maroon design tokens and components reused.
