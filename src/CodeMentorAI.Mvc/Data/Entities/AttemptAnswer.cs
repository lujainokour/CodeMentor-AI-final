using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[PrimaryKey("AttemptId", "QuestionId")]
[Index("AssessmentId", "QuestionId", Name = "IX_AttemptAnswers_AssessmentId_QuestionId")]
[Index("AttemptId", "AssessmentId", Name = "IX_AttemptAnswers_AttemptId_AssessmentId")]
[Index("QuestionId", "OptionId", Name = "IX_AttemptAnswers_QuestionId_OptionId")]
public partial class AttemptAnswer
{
    [Key]
    public int AttemptId { get; set; }

    [Key]
    public int QuestionId { get; set; }

    public int AssessmentId { get; set; }

    public int? OptionId { get; set; }

    [StringLength(8)]
    [Unicode(false)]
    public string ResponseKind { get; set; } = null!;

    [Precision(3)]
    public DateTime? AnsweredAtUtc { get; set; }

    [ForeignKey("AttemptId, AssessmentId")]
    [InverseProperty("AttemptAnswers")]
    public virtual AssessmentAttempt AssessmentAttempt { get; set; } = null!;

    [ForeignKey("AssessmentId, QuestionId")]
    [InverseProperty("AttemptAnswers")]
    public virtual Question Question { get; set; } = null!;

    [ForeignKey("QuestionId, OptionId")]
    [InverseProperty("AttemptAnswers")]
    public virtual QuestionOption? QuestionOption { get; set; }
}
