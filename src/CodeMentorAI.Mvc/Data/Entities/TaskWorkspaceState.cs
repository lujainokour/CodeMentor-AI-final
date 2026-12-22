using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[PrimaryKey("EnrollmentId", "TaskId")]
[Table("TaskWorkspaceState")]
[Index("TaskId", Name = "IX_TaskWorkspaceState_TaskId")]
public partial class TaskWorkspaceState
{
    [Key]
    public int EnrollmentId { get; set; }

    [Key]
    public int TaskId { get; set; }

    public string? DraftCode { get; set; }

    public string? DraftInput { get; set; }

    [Precision(3)]
    public DateTime? DraftUpdatedAtUtc { get; set; }

    public short HintsRevealedCount { get; set; }

    public bool HasAttempted { get; set; }

    public bool SolutionViewed { get; set; }

    [Precision(3)]
    public DateTime StateUpdatedAtUtc { get; set; }

    [ForeignKey("EnrollmentId")]
    [InverseProperty("TaskWorkspaceStates")]
    public virtual Enrollment Enrollment { get; set; } = null!;

    [ForeignKey("TaskId")]
    [InverseProperty("TaskWorkspaceStates")]
    public virtual CodingTask Task { get; set; } = null!;
}
