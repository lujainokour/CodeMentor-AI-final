# Manual actions remaining

Run PowerShell in `C:\Users\user\Desktop\lojiii final`.

1. **STT (local Whisper, default, no key):** Transcription runs on the CodeMentor server with Whisper.net (whisper.cpp) and the multilingual model `ggml-small-q5_1.bin` (190 MB, SHA1 `6fe57ddcfdd1c6b07cdcc73aaf620810ce5fc771`). The model lives in `src/CodeMentorAI.Mvc/AI/whisper/` and is git-ignored; on a fresh checkout download it with:

   ```powershell
   New-Item -ItemType Directory -Force .\src\CodeMentorAI.Mvc\AI\whisper | Out-Null
   Invoke-WebRequest https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin -OutFile .\src\CodeMentorAI.Mvc\AI\whisper\ggml-small-q5_1.bin
   ```

   **This machine (2026-12-20):** user secrets set `Speech:LocalModelPath=AI/whisper/ggml-large-v3-turbo-q5_0.bin` (574 MB, SHA1 `e050f7970618a659205450ad97eb95a18d69c9ee`, same download URL with that file name) and `Speech:GpuDevice=1` (Vulkan device 1 = RTX 3070; device 0 is the Intel iGPU, check with `vulkaninfo --summary`). The model loads and warms up at startup; a sentence takes ~0.6 s on the GPU versus ~12 s on CPU. Without a GPU keep the small model. `Speech:UseGpu`, `Speech:FlashAttention` and `Speech:VocabularyPrompt` are optional switches. The CUDA 12 runtime did not load with driver 528.92, so Vulkan is used. Real voice verified by the user in Chrome (correct, instant).

   The browser converts each recording to 16 kHz mono WAV; audio is not stored. Near-silent audio is refused (`no_speech`) and repetition loops are rejected, because Whisper invents repeated phrases on silence. A silent microphone was the cause of the first failed test: Windows itself recorded zeros until the default input was unmuted and set to full volume. `Speech:LocalModelPath` overrides the model path. Verified 2026-12-20 through the real `/api/accessibility/speech/transcribe` endpoint (QA student): English and Arabic synthesized speech transcribed correctly in about 3 s on this machine. A live microphone recording is still a manual check.

   *Optional OpenAI provider:* set `Speech:Provider=openai` and run `.\tools\Configure-AccessibleServices.ps1 -Speech` to store `Speech:ApiKey` (model `gpt-transcribe`). Without `Speech:Provider`, an API key alone selects OpenAI; otherwise local Whisper is used.

2. **C# runner:** Provision a dedicated managed Judge0 Extra CE-compatible service on a separate host, with patched supported .NET 10, authenticated HTTPS and `X-Auth-Token`. Obtain its URL and token. The provider must confirm worker isolation, no application/SQL secrets or data mounts, student network disabled, and enforced CPU/wall/memory/file/process limits. Do not use the public demo or deploy on the MVC/SQL host. Then run:

   ```powershell
   .\tools\Configure-AccessibleServices.ps1 -RunnerUrl 'https://YOUR-DEDICATED-RUNNER.example' -IsolationVerified
   ```

   Replace the URL and enter the token at the hidden prompt. The script discovers and pins the compatible C#/.NET 10 language/runtime, sends compile/output and infinite-loop timeout probes only to that remote service, and saves configuration after both pass. `-IsolationVerified` is your operator attestation; runtime metadata and smoke tests cannot prove infrastructure isolation. No runner download is needed on the application host. Setup script syntax is verified; live service tests await credentials. Provider contract: https://extra-ce.judge0.com/ . Public demo metadata currently lists .NET 8; it is not a supported production choice now. Support policy: https://dotnet.microsoft.com/en-us/platform/support/policy .

3. **Restart after setup:** Stop only your CodeMentor server with Ctrl+C in its terminal, then:

   ```powershell
   $env:ASPNETCORE_ENVIRONMENT='Development'
   $env:Auth__Origins__0='http://localhost:5198'
   dotnet run --project .\src\CodeMentorAI.Mvc --no-launch-profile --urls http://localhost:5198
   ```

4. **Microphone:** Run:

   ```powershell
   Start-Process 'ms-settings:privacy-microphone'
   Start-Process 'ms-settings:sound'
   ```

   Allow desktop microphone access. Select the physical input and speak during its Windows test: the meter must move. Use desktop Chrome/Edge, allow the microphone for http://localhost:5198 and select the same input. In Accessible Mode consent, record “Print open parenthesis one close parenthesis”, stop/review and check the actual transcript; repeat Arabic “اطبع الرقم واحد”.

   Diagnosis so far: missing server STT forced browser-vendor recognition, which produced no transcript in the embedded browser. Hardware failure is not established. No Windows meter movement means device/Windows permission; a moving meter but no browser input means browser device/permission; working capture but failed vendor recognition means browser speech support/network. Configured server STT avoids that vendor-recognition dependency. Provider failures still require checking key/project access and quota.

5. **NVDA:** The official installer is downloaded and its Authenticode signature validated as NV Access Limited. Run:

   ```powershell
   & "$env:TEMP\CodeMentor-setup\nvda_2026.3.2.exe"
   ```

   Review/accept terms, choose Install NVDA on this computer and approve Windows installation. Choose Insert as modifier. Open Insert+N → Tools → Speech Viewer. Test Python/C# using H for headings, F for fields, Tab/Shift+Tab, Enter in the source textarea, and Escape on settings. Insert+Space toggles browse/focus mode. Verify labels, error/output announcements, focus restoration and that Tab leaves the editor; repeat Arabic/English and reload after mode changes to check progress. If the temporary installer was removed: https://www.nvaccess.org/download/ . Guide: https://download.nvaccess.org/documentation/userGuide.html .

6. **TTS listening:** Exit NVDA with Insert+Q to distinguish its voice from application TTS, then:

   ```powershell
   Start-Process 'ms-settings:speech'
   ```

   Manage voices → Add voices: install English and Arabic voices if absent, then restart Chrome/Edge. These are Windows voice downloads; app TTS needs no API key. In each interaction language press Read code, Read current output/errors and Read tutor explanation. Listen for understandable speech/symbols; Stop audio must stop playback. Code stays LTR. Missing matching voices must produce an availability message. The prior audio tool could not listen, so human verification is required.

   Browser console voice inventory, after voices load:

   ```javascript
   console.table(speechSynthesis.getVoices().map(v=>({name:v.name,lang:v.lang})));
   ```

   Windows voice guidance: https://support.microsoft.com/en-us/accessibility/windows/narrator/appendix-a-supported-languages-and-voices . STT contract: https://developers.openai.com/api/docs/guides/speech-to-text .
