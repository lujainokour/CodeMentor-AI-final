# Robot sizing and nonvisual discovery

- Enlarged desktop mascot from 88px to 104px (about18%); phone mascot from76px to88px. Robot remains fixed; only its arm waves, briefly, with prefers-reduced-motion respected. Increased footer clearance and focus scrolling margins.
- First tabbable page control is a bilingual Voice assistant and accessible learning button. It is visible on focus and named in the accessibility tree, so finding the visual mascot is unnecessary. Normal initial focus is not stolen.
- Entry leads to voice setup directly when available, otherwise to accessible onboarding. An explicit Enable accessible voice and continue action saves the existing Student preferences (accessible mode + live voice). It does not record a disability or create a role.
- Signed-out visitors are guided to sign in. Service unavailability is reported honestly; text and keyboard remain available. Microphone starts only after Start conversation, followed by browser permission as needed.
- Automated checks cover first control/order/no focus theft, explicit preference activation, signed-out behavior and unavailable-provider feedback. Actual Edge inspection confirmed larger mascot, first-entry label in the accessibility tree and no old banner; after reconnecting the native Edge tool, keyboard navigation visibly focused the bilingual entry and Enter opened the real voice setup dialog with Start conversation. This verifies the keyboard path, not a complete NVDA session.

Changed: assistant-widget.js, voice-agent.js, workspace-shell.js, assistant-widget.css, speech-learning.css, assistant-robot.svg; added tools/robot-entry.test.cjs. No database/role/backend architecture changes.

Final automated suite: 62 passing Node test entries, zero failures; production JavaScript syntax and mascot SVG XML parsing passed. Screenshot: docs/screenshots/robot-first-keyboard-entry.png.
