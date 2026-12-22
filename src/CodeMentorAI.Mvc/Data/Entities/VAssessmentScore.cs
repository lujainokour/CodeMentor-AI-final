using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Keyless]
public partial class VAssessmentScore
{
    public int AttemptId { get; set; }

    public int UserId { get; set; }

    public int AssessmentId { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string Status { get; set; } = null!;

    [StringLength(20)]
    [Unicode(false)]
    public string EvidenceOrigin { get; set; } = null!;

    [Precision(3)]
    public DateTime? SubmittedAtUtc { get; set; }

    public int? QuestionCount { get; set; }

    public int? CorrectCount { get; set; }

    [Column(TypeName = "decimal(5, 2)")]
    public decimal? ScorePercent { get; set; }
}
