using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[PrimaryKey("SubmissionId", "TestCaseId")]
[Index("SubmissionId", "TaskId", Name = "IX_SubmissionTestResults_SubmissionId_TaskId")]
[Index("TaskId", "TestCaseId", Name = "IX_SubmissionTestResults_TaskId_TestCaseId")]
public partial class SubmissionTestResult
{
    [Key]
    public int SubmissionId { get; set; }

    [Key]
    public int TestCaseId { get; set; }

    public int TaskId { get; set; }

    public bool Passed { get; set; }

    public string ActualOutput { get; set; } = null!;

    [StringLength(2000)]
    public string? ErrorText { get; set; }

    public int? RuntimeMs { get; set; }

    [StringLength(16)]
    [Unicode(false)]
    public string ExecutionStatus { get; set; } = null!;

    [ForeignKey("SubmissionId, TaskId")]
    [InverseProperty("SubmissionTestResults")]
    public virtual CodeSubmission CodeSubmission { get; set; } = null!;

    [ForeignKey("TaskId, TestCaseId")]
    [InverseProperty("SubmissionTestResults")]
    public virtual TaskTestCase TaskTestCase { get; set; } = null!;
}
