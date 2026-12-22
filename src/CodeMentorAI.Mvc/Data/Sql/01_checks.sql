ALTER TABLE dbo.[Users] ADD CONSTRAINT [CK_Users_1] CHECK (RoleCode IN ('Student','Admin'));
GO
ALTER TABLE dbo.[Users] ADD CONSTRAINT [CK_Users_2] CHECK (AccountStatus IN ('Enabled','Suspended'));
GO
ALTER TABLE dbo.[Users] ADD CONSTRAINT [CK_Users_3] CHECK (Email = LOWER(LTRIM(RTRIM(Email))) COLLATE Latin1_General_100_BIN2 AND Email LIKE N'%_@_%._%' AND Email NOT LIKE N'% %');
GO
ALTER TABLE dbo.[Users] ADD CONSTRAINT [CK_Users_4] CHECK (LEN(LTRIM(RTRIM(FullName))) > 0);
GO
ALTER TABLE dbo.[Users] ADD CONSTRAINT [CK_Users_5] CHECK ((ReportedAge IS NULL AND AgeRecordedAtUtc IS NULL) OR (ReportedAge IS NOT NULL AND ReportedAge BETWEEN 1 AND 120 AND AgeRecordedAtUtc IS NOT NULL));
GO
ALTER TABLE dbo.[Languages] ADD CONSTRAINT [CK_Languages_1] CHECK (ContentReadinessCode IN ('Ready','ComingSoon'));
GO
ALTER TABLE dbo.[StudentProfiles] ADD CONSTRAINT [CK_StudentProfiles_1] CHECK (ExperienceCode IN ('Beginner','SomeExperience','Experienced'));
GO
ALTER TABLE dbo.[StudentProfiles] ADD CONSTRAINT [CK_StudentProfiles_2] CHECK (LearningGoalCode IN ('Foundations','Projects','Career'));
GO
ALTER TABLE dbo.[Courses] ADD CONSTRAINT [CK_Courses_1] CHECK (PublicationStatus IN ('Draft','Published','Archived'));
GO
ALTER TABLE dbo.[Levels] ADD CONSTRAINT [CK_Levels_1] CHECK (SortOrder > 0);
GO
ALTER TABLE dbo.[Levels] ADD CONSTRAINT [CK_Levels_2] CHECK (PublicationStatus IN ('Draft','Published','Archived'));
GO
ALTER TABLE dbo.[LevelObjectives] ADD CONSTRAINT [CK_LevelObjectives_1] CHECK (ObjectiveNo > 0);
GO
ALTER TABLE dbo.[Topics] ADD CONSTRAINT [CK_Topics_1] CHECK (ParentTopicId IS NULL OR ParentTopicId <> TopicId);
GO
ALTER TABLE dbo.[Lessons] ADD CONSTRAINT [CK_Lessons_1] CHECK (EstimatedMinutes > 0);
GO
ALTER TABLE dbo.[Lessons] ADD CONSTRAINT [CK_Lessons_2] CHECK (SortOrder > 0);
GO
ALTER TABLE dbo.[Lessons] ADD CONSTRAINT [CK_Lessons_3] CHECK (PublicationStatus IN ('Draft','Published','Archived'));
GO
ALTER TABLE dbo.[LessonResources] ADD CONSTRAINT [CK_LessonResources_1] CHECK (SortOrder > 0);
GO
ALTER TABLE dbo.[LessonResources] ADD CONSTRAINT [CK_LessonResources_2] CHECK (ResourceType IN ('Video','Documentation','Other'));
GO
ALTER TABLE dbo.[Assessments] ADD CONSTRAINT [CK_Assessments_1] CHECK (VersionNo > 0);
GO
ALTER TABLE dbo.[Assessments] ADD CONSTRAINT [CK_Assessments_2] CHECK ((Kind='Placement' AND ScopeCourseId IS NOT NULL AND ScopeLevelId IS NULL AND ScopeLessonId IS NULL AND PassPercent IS NULL) OR (Kind='LevelQuiz' AND ScopeCourseId IS NULL AND ScopeLevelId IS NOT NULL AND ScopeLessonId IS NULL AND PassPercent IS NOT NULL AND PassPercent BETWEEN 0 AND 100) OR (Kind='LessonCheck' AND ScopeCourseId IS NULL AND ScopeLevelId IS NULL AND ScopeLessonId IS NOT NULL AND PassPercent IS NOT NULL AND PassPercent=100));
GO
ALTER TABLE dbo.[Assessments] ADD CONSTRAINT [CK_Assessments_3] CHECK (PublicationStatus IN ('Draft','Published'));
GO
ALTER TABLE dbo.[Questions] ADD CONSTRAINT [CK_Questions_1] CHECK (SortOrder > 0);
GO
ALTER TABLE dbo.[QuestionOptions] ADD CONSTRAINT [CK_QuestionOptions_1] CHECK (SortOrder > 0);
GO
ALTER TABLE dbo.[AssessmentAttempts] ADD CONSTRAINT [CK_AssessmentAttempts_1] CHECK (Status IN ('InProgress','Submitted','Cancelled'));
GO
ALTER TABLE dbo.[AssessmentAttempts] ADD CONSTRAINT [CK_AssessmentAttempts_2] CHECK (CurrentQuestionNo IS NULL OR CurrentQuestionNo > 0);
GO
ALTER TABLE dbo.[AssessmentAttempts] ADD CONSTRAINT [CK_AssessmentAttempts_3] CHECK ((Status='Submitted' AND (EvidenceOrigin='browser-import' OR SubmittedAtUtc IS NOT NULL) AND (SubmittedAtUtc IS NULL OR StartedAtUtc IS NULL OR SubmittedAtUtc >= StartedAtUtc)) OR (Status <> 'Submitted' AND SubmittedAtUtc IS NULL));
GO
ALTER TABLE dbo.[AssessmentAttempts] ADD CONSTRAINT [CK_AssessmentAttempts_4] CHECK (EvidenceOrigin IN ('server','academic-seed','browser-import'));
GO
ALTER TABLE dbo.[AssessmentAttempts] ADD CONSTRAINT [CK_AssessmentAttempts_5] CHECK (EvidenceOrigin='browser-import' OR StartedAtUtc IS NOT NULL);
GO
ALTER TABLE dbo.[AssessmentAttempts] ADD CONSTRAINT [CK_AssessmentAttempts_6] CHECK ((EvidenceOrigin='browser-import' AND ImportedAtUtc IS NOT NULL) OR (EvidenceOrigin<>'browser-import' AND ImportedAtUtc IS NULL));
GO
ALTER TABLE dbo.[AttemptAnswers] ADD CONSTRAINT [CK_AttemptAnswers_1] CHECK ((ResponseKind='option' AND OptionId IS NOT NULL) OR (ResponseKind='unsure' AND OptionId IS NULL));
GO
ALTER TABLE dbo.[Enrollments] ADD CONSTRAINT [CK_Enrollments_1] CHECK (ParticipationStatus IN ('Active','Paused','Completed'));
GO
ALTER TABLE dbo.[Enrollments] ADD CONSTRAINT [CK_Enrollments_2] CHECK (EvidenceOrigin IN ('server','academic-seed','browser-import'));
GO
ALTER TABLE dbo.[LessonCompletions] ADD CONSTRAINT [CK_LessonCompletions_1] CHECK (CompletionMethod IN ('manual','correct-answer','imported'));
GO
ALTER TABLE dbo.[LessonCompletions] ADD CONSTRAINT [CK_LessonCompletions_2] CHECK (EvidenceOrigin IN ('server','academic-seed','browser-import'));
GO
ALTER TABLE dbo.[LessonCompletions] ADD CONSTRAINT [CK_LessonCompletions_3] CHECK ((EvidenceOrigin='browser-import' AND CompletionMethod='imported' AND ImportedAtUtc IS NOT NULL) OR (EvidenceOrigin<>'browser-import' AND CompletionMethod<>'imported' AND ImportedAtUtc IS NULL AND CompletedAtUtc IS NOT NULL));
GO
ALTER TABLE dbo.[CodingTasks] ADD CONSTRAINT [CK_CodingTasks_1] CHECK (VersionNo > 0);
GO
ALTER TABLE dbo.[CodingTasks] ADD CONSTRAINT [CK_CodingTasks_2] CHECK (SortOrder > 0);
GO
ALTER TABLE dbo.[CodingTasks] ADD CONSTRAINT [CK_CodingTasks_3] CHECK (TaskKind IN ('Exercise','FinalProject'));
GO
ALTER TABLE dbo.[CodingTasks] ADD CONSTRAINT [CK_CodingTasks_4] CHECK (PublicationStatus IN ('Draft','Published'));
GO
ALTER TABLE dbo.[TaskTestCases] ADD CONSTRAINT [CK_TaskTestCases_1] CHECK (CaseNo > 0);
GO
ALTER TABLE dbo.[TaskHints] ADD CONSTRAINT [CK_TaskHints_1] CHECK (HintNo > 0);
GO
ALTER TABLE dbo.[TaskWorkspaceState] ADD CONSTRAINT [CK_TaskWorkspaceState_1] CHECK (HintsRevealedCount >= 0);
GO
ALTER TABLE dbo.[TaskWorkspaceState] ADD CONSTRAINT [CK_TaskWorkspaceState_2] CHECK (SolutionViewed=0 OR HasAttempted=1);
GO
ALTER TABLE dbo.[CodeSubmissions] ADD CONSTRAINT [CK_CodeSubmissions_1] CHECK (EvaluationStatus IN ('Pending','Running','Completed','Error','Cancelled'));
GO
ALTER TABLE dbo.[CodeSubmissions] ADD CONSTRAINT [CK_CodeSubmissions_2] CHECK (EvidenceOrigin IN ('server','academic-seed','browser-import'));
GO
ALTER TABLE dbo.[CodeSubmissions] ADD CONSTRAINT [CK_CodeSubmissions_3] CHECK (EvidenceOrigin='browser-import' OR SubmittedAtUtc IS NOT NULL);
GO
ALTER TABLE dbo.[CodeSubmissions] ADD CONSTRAINT [CK_CodeSubmissions_4] CHECK ((EvaluationStatus IN ('Pending','Running') AND FinishedAtUtc IS NULL) OR (EvaluationStatus IN ('Completed','Error','Cancelled') AND (EvidenceOrigin='browser-import' OR FinishedAtUtc IS NOT NULL) AND (FinishedAtUtc IS NULL OR SubmittedAtUtc IS NULL OR FinishedAtUtc >= SubmittedAtUtc)));
GO
ALTER TABLE dbo.[CodeSubmissions] ADD CONSTRAINT [CK_CodeSubmissions_5] CHECK ((EvaluationStatus='Error' AND EvaluationError IS NOT NULL) OR (EvaluationStatus<>'Error' AND EvaluationError IS NULL));
GO
ALTER TABLE dbo.[CodeSubmissions] ADD CONSTRAINT [CK_CodeSubmissions_6] CHECK ((EvidenceOrigin='browser-import' AND ImportedAtUtc IS NOT NULL) OR (EvidenceOrigin<>'browser-import' AND ImportedAtUtc IS NULL));
GO
ALTER TABLE dbo.[SubmissionTestResults] ADD CONSTRAINT [CK_SubmissionTestResults_1] CHECK (RuntimeMs IS NULL OR RuntimeMs >= 0);
GO
ALTER TABLE dbo.[SubmissionTestResults] ADD CONSTRAINT [CK_SubmissionTestResults_2] CHECK ((ExecutionStatus='Success' AND ErrorText IS NULL) OR (ExecutionStatus IN ('RuntimeError','Timeout') AND Passed=0 AND ErrorText IS NOT NULL));
GO
