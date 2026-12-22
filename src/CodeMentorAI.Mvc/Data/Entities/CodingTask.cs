using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("LevelId", Name = "IX_CodingTasks_LevelId")]
[Index("TaskCode", "VersionNo", Name = "UQ_CodingTasks_1", IsUnique = true)]
public partial class CodingTask
{
    [Key]
    public int TaskId { get; set; }

    public int LevelId { get; set; }

    [StringLength(80)]
    [Unicode(false)]
    public string TaskCode { get; set; } = null!;

    public short VersionNo { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string TaskKind { get; set; } = null!;

    [StringLength(200)]
    public string Title { get; set; } = null!;

    public string Description { get; set; } = null!;

    public string RequirementsText { get; set; } = null!;

    public string StarterCode { get; set; } = null!;

    public string SampleInput { get; set; } = null!;

    public string SampleOutput { get; set; } = null!;

    public string ReferenceSolution { get; set; } = null!;

    public string SolutionExplanation { get; set; } = null!;

    public string? VerificationCode { get; set; }

    public short SortOrder { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string PublicationStatus { get; set; } = null!;

    [InverseProperty("Task")]
    public virtual ICollection<CodeSubmission> CodeSubmissions { get; set; } = new List<CodeSubmission>();

    [ForeignKey("LevelId")]
    [InverseProperty("CodingTasks")]
    public virtual Level Level { get; set; } = null!;

    [InverseProperty("Task")]
    public virtual ICollection<TaskHint> TaskHints { get; set; } = new List<TaskHint>();

    [InverseProperty("Task")]
    public virtual ICollection<TaskTestCase> TaskTestCases { get; set; } = new List<TaskTestCase>();

    [InverseProperty("Task")]
    public virtual ICollection<TaskWorkspaceState> TaskWorkspaceStates { get; set; } = new List<TaskWorkspaceState>();

    [ForeignKey("TaskId")]
    [InverseProperty("Tasks")]
    public virtual ICollection<Topic> Topics { get; set; } = new List<Topic>();
}
