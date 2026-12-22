/* Consistency report: what StudentRecords claims versus what the relational learning tables hold. Read-only.
   Run: sqlcmd -S . -d CodeMentorAI_Mvc_Dev -W -s "|" -i tools\verify-ledger.sql
   A difference is only acceptable when it is a claim the server refused or skipped (no answers behind a score, no onboarding...). */
SET NOCOUNT ON;

;WITH rec AS (
    SELECT r.UserId, u.Email,
           CASE WHEN r.StoreKey LIKE '%:%' THEN LEFT(r.StoreKey, CHARINDEX(':', r.StoreKey) - 1) ELSE 'python' END AS Lang, r.Value
    FROM dbo.StudentRecords r JOIN dbo.Users u ON u.UserId = r.UserId
    WHERE r.StoreKey LIKE '%codementor-demo-learning' AND ISJSON(r.Value) = 1),
claimed AS (
    SELECT rec.UserId, rec.Email, rec.Lang,
           (SELECT COUNT(*) FROM OPENJSON(rec.Value, '$.lessons')) AS ClaimedLessons,
           (SELECT COUNT(*) FROM OPENJSON(rec.Value, '$.quizAttempts')) AS ClaimedAttempts,
           (SELECT COUNT(*) FROM OPENJSON(rec.Value, '$.tasks')) AS ClaimedTasks
    FROM rec),
held AS (
    SELECT c.UserId, c.Email, c.Lang, c.ClaimedLessons, c.ClaimedAttempts, c.ClaimedTasks,
           (SELECT COUNT(*) FROM dbo.Enrollments e JOIN dbo.Courses co ON co.CourseId = e.CourseId JOIN dbo.LessonCompletions lc ON lc.EnrollmentId = e.EnrollmentId
             WHERE e.StudentId = c.UserId AND co.Slug = c.Lang + '-core') AS HeldLessons,
           (SELECT COUNT(*) FROM dbo.AssessmentAttempts a JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId JOIN dbo.Levels lv ON lv.LevelId = s.ScopeLevelId JOIN dbo.Courses co ON co.CourseId = lv.CourseId
             WHERE a.UserId = c.UserId AND s.Kind = 'LevelQuiz' AND a.Status = 'Submitted' AND co.Slug = c.Lang + '-core') AS HeldAttempts,
           (SELECT COUNT(DISTINCT t.TaskCode) FROM dbo.Enrollments e JOIN dbo.Courses co ON co.CourseId = e.CourseId JOIN dbo.vSubmissionOutcomes o ON o.EnrollmentId = e.EnrollmentId JOIN dbo.CodingTasks t ON t.TaskId = o.TaskId
             WHERE e.StudentId = c.UserId AND co.Slug = c.Lang + '-core' AND o.AllTestsPassed = 1) AS HeldTasks
    FROM claimed c)
SELECT 'PER STUDENT' AS [report], Email, Lang,
       ClaimedLessons, HeldLessons, ClaimedAttempts, HeldAttempts, ClaimedTasks, HeldTasks,
       CASE WHEN ClaimedLessons = HeldLessons AND ClaimedAttempts = HeldAttempts AND ClaimedTasks = HeldTasks THEN 'identical'
            WHEN HeldLessons <= ClaimedLessons AND HeldAttempts <= ClaimedAttempts AND HeldTasks <= ClaimedTasks THEN 'held < claimed (skipped or refused claims; see the import report)'
            ELSE 'HELD > CLAIMED (investigate)' END AS Verdict
FROM held ORDER BY Email, Lang;

SELECT 'TOTALS' AS [report],
       (SELECT COUNT(*) FROM dbo.StudentRecords WHERE StoreKey LIKE '%codementor-demo-learning') AS LearningRecords,
       (SELECT COUNT(*) FROM dbo.StudentProfiles) AS Profiles, (SELECT COUNT(*) FROM dbo.Enrollments) AS Enrollments,
       (SELECT COUNT(*) FROM dbo.LessonCompletions) AS LessonCompletions,
       (SELECT COUNT(*) FROM dbo.AssessmentAttempts a JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId WHERE s.Kind = 'LevelQuiz') AS QuizAttempts,
       (SELECT COUNT(*) FROM dbo.AssessmentAttempts a JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId WHERE s.Kind = 'LessonCheck') AS LessonCheckAttempts,
       (SELECT COUNT(*) FROM dbo.CodeSubmissions) AS CodeSubmissions;

/* integrity: each of these must be 0 */
SELECT 'INTEGRITY' AS [report], x.Name, x.Violations FROM (
    SELECT 'duplicate lesson completions' AS Name, COUNT(*) AS Violations FROM (SELECT EnrollmentId, LessonId FROM dbo.LessonCompletions GROUP BY EnrollmentId, LessonId HAVING COUNT(*) > 1) d
    UNION ALL SELECT 'submitted attempts without an answer for every question', COUNT(*) FROM dbo.AssessmentAttempts a WHERE a.Status = 'Submitted'
        AND (SELECT COUNT(*) FROM dbo.AttemptAnswers x WHERE x.AttemptId = a.AttemptId) <> (SELECT COUNT(*) FROM dbo.Questions q WHERE q.AssessmentId = a.AssessmentId)
    UNION ALL SELECT 'attempts that are not submitted (left open)', COUNT(*) FROM dbo.AssessmentAttempts WHERE Status <> 'Submitted'
    UNION ALL SELECT 'completions without an active enrollment', COUNT(*) FROM dbo.LessonCompletions lc JOIN dbo.Enrollments e ON e.EnrollmentId = lc.EnrollmentId WHERE e.ParticipationStatus <> 'Active'
    UNION ALL SELECT 'correct-answer completions without a passing lesson-check attempt', COUNT(*) FROM dbo.LessonCompletions lc JOIN dbo.Enrollments e ON e.EnrollmentId = lc.EnrollmentId WHERE lc.CompletionMethod = 'correct-answer'
        AND NOT EXISTS (SELECT 1 FROM dbo.AssessmentAttempts a JOIN dbo.vAssessmentScores v ON v.AttemptId = a.AttemptId JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId
                        WHERE a.UserId = e.StudentId AND s.ScopeLessonId = lc.LessonId AND a.Status = 'Submitted' AND v.ScorePercent = 100)
    UNION ALL SELECT 'quiz attempts before all lessons of the level were completed', COUNT(*) FROM dbo.AssessmentAttempts a JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId AND s.Kind = 'LevelQuiz'
        JOIN dbo.Levels lv ON lv.LevelId = s.ScopeLevelId JOIN dbo.Enrollments e ON e.StudentId = a.UserId AND e.CourseId = lv.CourseId
        WHERE (SELECT COUNT(*) FROM dbo.Lessons l WHERE l.LevelId = lv.LevelId) > (SELECT COUNT(*) FROM dbo.LessonCompletions lc JOIN dbo.Lessons l ON l.LessonId = lc.LessonId WHERE lc.EnrollmentId = e.EnrollmentId AND l.LevelId = lv.LevelId)
    UNION ALL SELECT 'passed test results whose output differs from the expected output', COUNT(*) FROM dbo.SubmissionTestResults r JOIN dbo.TaskTestCases t ON t.TestCaseId = r.TestCaseId WHERE r.Passed = 1 AND r.ActualOutput COLLATE Latin1_General_100_BIN2 <> t.ExpectedOutput COLLATE Latin1_General_100_BIN2
    UNION ALL SELECT 'student rows reachable without a StudentProfile', COUNT(*) FROM dbo.Enrollments e WHERE NOT EXISTS (SELECT 1 FROM dbo.StudentProfiles p WHERE p.UserId = e.StudentId)
) x ORDER BY x.Name;

/* the curriculum itself */
SELECT 'CURRICULUM' AS [report], co.Slug, (SELECT COUNT(*) FROM dbo.Levels l WHERE l.CourseId = co.CourseId) AS Levels,
       (SELECT COUNT(*) FROM dbo.Lessons ls JOIN dbo.Levels l ON l.LevelId = ls.LevelId WHERE l.CourseId = co.CourseId) AS Lessons,
       (SELECT COUNT(*) FROM dbo.Questions q JOIN dbo.Assessments a ON a.AssessmentId = q.AssessmentId JOIN dbo.Levels l ON l.LevelId = a.ScopeLevelId WHERE l.CourseId = co.CourseId) AS QuizQuestions,
       (SELECT COUNT(*) FROM dbo.CodingTasks t JOIN dbo.Levels l ON l.LevelId = t.LevelId WHERE l.CourseId = co.CourseId) AS Tasks,
       (SELECT COUNT(*) FROM dbo.TaskTestCases tc JOIN dbo.CodingTasks t ON t.TaskId = tc.TaskId JOIN dbo.Levels l ON l.LevelId = t.LevelId WHERE l.CourseId = co.CourseId) AS TestCases
FROM dbo.Courses co ORDER BY co.Slug;

/* Phase 6 parity: onboarding, placement, choices and drafts versus StudentRecords */
;WITH ob AS (SELECT r.UserId, JSON_VALUE(r.Value,'$.language') AS Lang, JSON_VALUE(r.Value,'$.experience') AS Exp, JSON_VALUE(r.Value,'$.goal') AS Goal FROM dbo.StudentRecords r WHERE r.StoreKey = 'codementor-demo-onboarding' AND ISJSON(r.Value) = 1)
SELECT 'PHASE 6 PROFILE PARITY' AS [report], COUNT(*) AS OnboardingRecords,
       SUM(CASE WHEN p.UserId IS NOT NULL THEN 1 ELSE 0 END) AS WithProfile,
       SUM(CASE WHEN p.UserId IS NOT NULL AND l.Slug = ob.Lang
                 AND p.ExperienceCode = CASE ob.Exp WHEN 'beginner' THEN 'Beginner' WHEN 'basics' THEN 'SomeExperience' WHEN 'practising' THEN 'Experienced' END
                 AND p.LearningGoalCode = CASE ob.Goal WHEN 'foundations' THEN 'Foundations' WHEN 'problem-solving' THEN 'ProblemSolving' WHEN 'projects' THEN 'Projects' END THEN 1 ELSE 0 END) AS ProfileMatchesRecord
FROM ob LEFT JOIN dbo.StudentProfiles p ON p.UserId = ob.UserId LEFT JOIN dbo.Languages l ON l.LanguageId = p.PreferredLanguageId;

SELECT 'PHASE 6 PLACEMENT' AS [report],
       (SELECT COUNT(*) FROM dbo.StudentRecords WHERE StoreKey LIKE '%codementor-demo-placement' ) AS PlacementRecords,
       (SELECT COUNT(*) FROM dbo.PlacementAttemptRefs) AS AttemptRefs,
       (SELECT COUNT(*) FROM dbo.AssessmentAttempts a JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId WHERE s.Kind = 'Placement') AS PlacementAttempts,
       (SELECT COUNT(*) FROM dbo.StudentRecords WHERE StoreKey LIKE '%codementor-demo-placement-choice') AS ChoiceRecords,
       (SELECT COUNT(*) FROM dbo.PlacementChoices) AS ValidatedChoices,
       (SELECT COUNT(*) FROM dbo.StudentRecords WHERE StoreKey LIKE '%codementor-demo-code-%') AS DraftRecords,
       (SELECT COUNT(*) FROM dbo.TaskWorkspaceState WHERE DraftCode IS NOT NULL) AS DraftRows;

SELECT 'PHASE 6 INTEGRITY' AS [report], x.Name, x.Violations FROM (
    SELECT 'choices whose attempt is not a submitted placement of the same student' AS Name, COUNT(*) AS Violations FROM dbo.PlacementChoices c
        WHERE NOT EXISTS (SELECT 1 FROM dbo.PlacementAttemptRefs r JOIN dbo.AssessmentAttempts a ON a.AttemptId = r.AttemptId WHERE r.ClientAttemptId = c.ClientAttemptId AND r.UserId = c.UserId AND a.Status = 'Submitted')
    UNION ALL SELECT 'start level above the maximum skip (3) or override not from level 1', COUNT(*) FROM dbo.PlacementChoices WHERE StartLevel > 3 OR (Mode = 'override' AND StartLevel <> 1)
    UNION ALL SELECT 'placement attempts left in progress with all answers missing and a submitted time', COUNT(*) FROM dbo.AssessmentAttempts a JOIN dbo.Assessments s ON s.AssessmentId = a.AssessmentId WHERE s.Kind = 'Placement' AND a.Status <> 'Submitted' AND a.SubmittedAtUtc IS NOT NULL
) x;
