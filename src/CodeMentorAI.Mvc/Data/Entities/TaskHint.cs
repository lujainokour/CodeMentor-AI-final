using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[PrimaryKey("TaskId", "HintNo")]
public partial class TaskHint
{
    [Key]
    public int TaskId { get; set; }

    [Key]
    public short HintNo { get; set; }

    [StringLength(2000)]
    public string HintText { get; set; } = null!;

    [ForeignKey("TaskId")]
    [InverseProperty("TaskHints")]
    public virtual CodingTask Task { get; set; } = null!;
}
