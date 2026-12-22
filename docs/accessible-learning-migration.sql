BEGIN TRANSACTION;
CREATE TABLE [AccessibilityPreferences] (
    [UserId] int NOT NULL,
    [LearningMode] varchar(12) NOT NULL,
    [InteractionLanguage] varchar(2) NOT NULL,
    [NarrationEnabled] bit NOT NULL,
    [SpeechRate] float NOT NULL,
    [SymbolVerbosity] varchar(8) NOT NULL,
    [Revision] int NOT NULL,
    [UpdatedAtUtc] datetime2(3) NOT NULL,
    CONSTRAINT [PK_AccessibilityPreferences] PRIMARY KEY ([UserId]),
    CONSTRAINT [CK_AccessibilityPreferences_Language] CHECK ([InteractionLanguage] IN ('en','ar')),
    CONSTRAINT [CK_AccessibilityPreferences_Mode] CHECK ([LearningMode] IN ('standard','accessible')),
    CONSTRAINT [CK_AccessibilityPreferences_Rate] CHECK ([SpeechRate] >= 0.5 AND [SpeechRate] <= 2),
    CONSTRAINT [CK_AccessibilityPreferences_Revision] CHECK ([Revision] >= 1),
    CONSTRAINT [CK_AccessibilityPreferences_Symbols] CHECK ([SymbolVerbosity] IN ('brief','detailed')),
    CONSTRAINT [FK_AccessibilityPreferences_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([UserId]) ON DELETE CASCADE
);

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261214222339_AccessibleLearningPreferences', N'10.0.15');

COMMIT;
GO

