# CodeMentor AI — Back-End (ASP.NET Core MVC)

CodeMentor AI is a platform for learning programming. Students follow a structured path in one language
(Python, JavaScript, Java, C#, and more), level by level: lessons, graded level quizzes and practice tasks.
The platform also connects students with mentors, services and companies (internships and placement).
Admins manage accounts, companies and content.

## Tech stack
- ASP.NET Core MVC on .NET 10 (C#)
- Entity Framework Core 10 + SQL Server (default instance `.`, database `CodeMentorAI_Mvc_Dev`)
- Cookie sessions stored in the database, CSRF protection, scrypt password hashing
- Razor views + JavaScript front end (wwwroot)
- xUnit tests (WebApplicationFactory) and Node smoke tests for the APIs

## Run it
Requirements: .NET 10 SDK and SQL Server (the MSSQLSERVER service, Windows authentication).
The connection string is in `src/CodeMentorAI.Mvc/appsettings.Development.json`:
`Server=.;Database=CodeMentorAI_Mvc_Dev;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true`.
To use LocalDB instead, change `Server=.` to `Server=(localdb)\MSSQLLocalDB` (then `restart-localdb.cmd` helps if LocalDB gets stuck).

1. Database — choose one:
   - Restore the ready database (courses, levels, accounts, progress) with SQL Server Management Studio
     (server `.`, right-click Databases > Restore Database > Device > `database\CodeMentorAI_Mvc_Dev.bak`), or:
     ```
     sqlcmd -S . -E -Q "RESTORE DATABASE [CodeMentorAI_Mvc_Dev] FROM DISK = N'<full path>\database\CodeMentorAI_Mvc_Dev.bak' WITH REPLACE"
     ```
     (WITH REPLACE overwrites an existing database with the same name. SQL Server must be able to read the .bak folder;
     copy it to C:\Users\Public first if access is denied.)
   - Or create an empty one from the EF Core migrations:
     ```
     dotnet ef database update --project src/CodeMentorAI.Mvc
     ```
     The curriculum is seeded automatically when the app starts in Development (insert-only).
     Create the first admin with `dotnet run --project src/CodeMentorAI.Mvc -- --create-admin --email you@example.com --name "Your Name"`.
2. Start the site: in Visual Studio press **Ctrl+F5** (Start Without Debugging, profile `http`), or
   ```
   dotnet run --project src/CodeMentorAI.Mvc --urls http://localhost:5183
   ```
   Open http://localhost:5183.
   With F5 (debugging), Visual Studio pauses the whole site whenever the API reports an ordinary error such as a wrong
   password (the app uses exceptions for API errors). Use Ctrl+F5 for normal use, or untick
   "Break when this exception type is user-unhandled" for ApiException in the exception dialog.
3. Tests: `dotnet test`

Test accounts: `docs/TEST-ACCOUNTS.txt`.

## Main features
**Student (User)**
- Sign up / sign in, email verification, password reset, profile
- Choose a language; learning path with levels that unlock in order
- Lessons with worked examples, common mistakes, practice questions and a mini exercise with an in-browser runner
- Graded level quizzes (scored on the server), progress page and learning records
- Mentoring sessions, services, internships and placement
- AI assistant (provider key stays on the server)

**Admin**
- Account access management (approve, suspend, roles)
- Company management and review
- Platform and teaching content management

**Company / Teacher** — workspaces for postings, applicants and teaching.

**AI features** (details: `docs/ai-model.md`)
- Admin → People → **Student insights (AI)**: every student's level (Bayesian Knowledge Tracing per topic) and a
  "needs attention" flag from a logistic-regression model (ONNX, run on the server with ONNX Runtime), with the top
  reasons, topic mastery, 14 days of study time and an optional AI-written summary.
- Student → **My progress**: "My level" card (level, mastery, strongest topics, what to focus on; no risk wording).
- Student → **My study plan**: real study time is tracked (30-second heartbeat, only while the tab is visible and the
  student is active); a 7-day plan is built from the chosen or real daily minutes, next lessons, weak topics and
  practice tasks, with an optional AI coach note. Days can be ticked as done.
- **Ask CodeMentor** knows the page the student is on (lesson, task, code, last error) and accepts a screenshot
  (📎 upload, 📸 capture, or paste; PNG/JPEG/WebP up to 2 MB, checked by content). Everything except the AI text
  works without an API key.
- Student → **Dashboard → Today**: today's study-plan item, the student's level and minutes studied today in one card.
  Every AI feature carries the same small "AI" badge (sidebar, cards, Ask CodeMentor button).

**Payments** (details: `docs/payments.md`)
- CliQ payments through the JoPACC Open Banking **sandbox** (no real money): Premium plan (Plans page → Pay with CliQ)
  and paid platform-session bookings (My platform bookings → Pay with CliQ). The server sets every amount; access opens
  only when the bank accepts. Admin → Platform sessions → **Payments** lists them. Switched off with `JoPacc:Enabled`.

**Interface**
- One sidebar design for students, admins and companies: sections with labels, full names, pinned open or an icon rail
  (remembered between pages), a drawer on phones.
- Pages appear complete (no layout jumps while scripts load) and fade into each other when navigating
  (View Transitions in supporting browsers; others navigate as before). Respects "reduce motion".

## Folder map
```
CodeMentorAI.sln
src/CodeMentorAI.Mvc/
    Controllers/    page controllers + API controllers (Api*Controller)
    Auth/           sessions, sign-in, verification, password reset, middleware
    Admin/ Student/ Teaching/ Companies/ Mentoring/ Services/ Assistant/   business logic per area
    Insights/       risk model (ONNX), mastery (BKT), features, study time and study plans
    Payments/       CliQ payments (JoPACC sandbox gateway, Payments table, rules)
    AI/             codementor_risk.onnx (embedded in the build)
    Data/           DbContext, entities, EF migrations, SQL checks/triggers, curriculum seeder
    Models/ Views/  view models and Razor views
    wwwroot/        CSS, JavaScript, images, curriculum and lesson content
tests/CodeMentorAI.Mvc.Tests/   xUnit integration tests
tools/          smoke tests (*.mjs) and curriculum extract scripts
database/       CodeMentorAI_Mvc_Dev.bak (database backup)
docs/           test accounts, restore guide, deployment notes, migration status
```
