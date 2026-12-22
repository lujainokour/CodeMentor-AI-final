using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[PrimaryKey("LevelId", "ObjectiveNo")]
public partial class LevelObjective
{
    [Key]
    public int LevelId { get; set; }

    [Key]
    public short ObjectiveNo { get; set; }

    [StringLength(1000)]
    public string ObjectiveText { get; set; } = null!;

    [ForeignKey("LevelId")]
    [InverseProperty("LevelObjectives")]
    public virtual Level Level { get; set; } = null!;
}
