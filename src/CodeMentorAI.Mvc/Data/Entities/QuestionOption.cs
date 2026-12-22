using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("QuestionId", "SortOrder", Name = "UQ_QuestionOptions_1", IsUnique = true)]
[Index("QuestionId", "OptionId", Name = "UQ_QuestionOptions_2", IsUnique = true)]
public partial class QuestionOption
{
    [Key]
    public int OptionId { get; set; }

    public int QuestionId { get; set; }

    [StringLength(1000)]
    public string OptionText { get; set; } = null!;

    public bool IsCorrect { get; set; }

    public short SortOrder { get; set; }

    [InverseProperty("QuestionOption")]
    public virtual ICollection<AttemptAnswer> AttemptAnswers { get; set; } = new List<AttemptAnswer>();

    [ForeignKey("QuestionId")]
    [InverseProperty("QuestionOptions")]
    public virtual Question Question { get; set; } = null!;
}
