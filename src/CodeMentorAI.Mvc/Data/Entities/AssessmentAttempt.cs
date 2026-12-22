using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("AssessmentId", Name = "IX_AssessmentAttempts_AssessmentId")]
[Index("UserId", Name = "IX_AssessmentAttempts_UserId")]
[Index("AttemptId", "AssessmentId", Name = "UQ_AssessmentAttempts_1", IsUnique = true)]
public partial class AssessmentAttempt
{
    [Key]
    public int AttemptId { get; set; }

    public int UserId { get; set; }

    public int AssessmentId { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string Status { get; set; } = null!;

    public short? CurrentQuestionNo { get; set; }

    [Precision(3)]
    public DateTime? StartedAtUtc { get; set; }

    [Precision(3)]
    public DateTime? SubmittedAtUtc { get; set; }

    [StringLength(20)]
    [Unicode(false)]
    public string EvidenceOrigin { get; set; } = null!;

    [Precision(3)]
    public DateTime? ImportedAtUtc { get; set; }

    [ForeignKey("AssessmentId")]
    [InverseProperty("AssessmentAttempts")]
    public virtual Assessment Assessment { get; set; } = null!;

    [InverseProperty("AssessmentAttempt")]
    public virtual ICollection<AttemptAnswer> AttemptAnswers { get; set; } = new List<AttemptAnswer>();

    [ForeignKey("UserId")]
    [InverseProperty("AssessmentAttempts")]
    public virtual StudentProfile User { get; set; } = null!;
}
