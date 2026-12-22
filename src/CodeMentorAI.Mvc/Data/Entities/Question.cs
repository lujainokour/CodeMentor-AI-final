using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("TopicId", Name = "IX_Questions_TopicId")]
[Index("AssessmentId", "SortOrder", Name = "UQ_Questions_1", IsUnique = true)]
[Index("AssessmentId", "QuestionId", Name = "UQ_Questions_2", IsUnique = true)]
public partial class Question
{
    [Key]
    public int QuestionId { get; set; }

    public int AssessmentId { get; set; }

    public int TopicId { get; set; }

    public string Prompt { get; set; } = null!;

    public string? CodeSnippet { get; set; }

    public string? Explanation { get; set; }

    public short SortOrder { get; set; }

    [ForeignKey("AssessmentId")]
    [InverseProperty("Questions")]
    public virtual Assessment Assessment { get; set; } = null!;

    [InverseProperty("Question")]
    public virtual ICollection<AttemptAnswer> AttemptAnswers { get; set; } = new List<AttemptAnswer>();

    [InverseProperty("Question")]
    public virtual ICollection<QuestionOption> QuestionOptions { get; set; } = new List<QuestionOption>();

    [ForeignKey("TopicId")]
    [InverseProperty("Questions")]
    public virtual Topic Topic { get; set; } = null!;
}
