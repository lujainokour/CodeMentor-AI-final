using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("EnrollmentId", Name = "IX_CodeSubmissions_EnrollmentId")]
[Index("TaskId", Name = "IX_CodeSubmissions_TaskId")]
[Index("SubmissionId", "TaskId", Name = "UQ_CodeSubmissions_1", IsUnique = true)]
public partial class CodeSubmission
{
    [Key]
    public int SubmissionId { get; set; }

    public int EnrollmentId { get; set; }

    public int TaskId { get; set; }

    public string CodeText { get; set; } = null!;

    [Precision(3)]
    public DateTime? SubmittedAtUtc { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string EvaluationStatus { get; set; } = null!;

    [Precision(3)]
    public DateTime? FinishedAtUtc { get; set; }

    [StringLength(2000)]
    public string? EvaluationError { get; set; }

    [StringLength(100)]
    public string ExecutionEnvironment { get; set; } = null!;

    [StringLength(80)]
    public string? RuntimeVersion { get; set; }

    [StringLength(80)]
    public string? EvaluatorVersion { get; set; }

    [StringLength(20)]
    [Unicode(false)]
    public string EvidenceOrigin { get; set; } = null!;

    [Precision(3)]
    public DateTime? ImportedAtUtc { get; set; }

    [ForeignKey("EnrollmentId")]
    [InverseProperty("CodeSubmissions")]
    public virtual Enrollment Enrollment { get; set; } = null!;

    [InverseProperty("CodeSubmission")]
    public virtual ICollection<SubmissionTestResult> SubmissionTestResults { get; set; } = new List<SubmissionTestResult>();

    [ForeignKey("TaskId")]
    [InverseProperty("CodeSubmissions")]
    public virtual CodingTask Task { get; set; } = null!;
}
