using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("CourseId", "SortOrder", Name = "UQ_Levels_1", IsUnique = true)]
public partial class Level
{
    [Key]
    public int LevelId { get; set; }

    public int CourseId { get; set; }

    [StringLength(200)]
    public string Title { get; set; } = null!;

    public string Description { get; set; } = null!;

    public short SortOrder { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string PublicationStatus { get; set; } = null!;

    [Precision(3)]
    public DateTime CreatedAtUtc { get; set; }

    [InverseProperty("ScopeLevel")]
    public virtual ICollection<Assessment> Assessments { get; set; } = new List<Assessment>();

    [InverseProperty("Level")]
    public virtual ICollection<CodingTask> CodingTasks { get; set; } = new List<CodingTask>();

    [ForeignKey("CourseId")]
    [InverseProperty("Levels")]
    public virtual Course Course { get; set; } = null!;

    [InverseProperty("Level")]
    public virtual ICollection<Lesson> Lessons { get; set; } = new List<Lesson>();

    [InverseProperty("Level")]
    public virtual ICollection<LevelObjective> LevelObjectives { get; set; } = new List<LevelObjective>();
}
