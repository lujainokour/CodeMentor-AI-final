using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("TopicId", Name = "IX_Lessons_TopicId")]
[Index("LevelId", "Slug", Name = "UQ_Lessons_1", IsUnique = true)]
[Index("LevelId", "SortOrder", Name = "UQ_Lessons_2", IsUnique = true)]
public partial class Lesson
{
    [Key]
    public int LessonId { get; set; }

    public int LevelId { get; set; }

    public int TopicId { get; set; }

    [StringLength(80)]
    [Unicode(false)]
    public string Slug { get; set; } = null!;

    [StringLength(200)]
    public string Title { get; set; } = null!;

    [StringLength(1000)]
    public string Summary { get; set; } = null!;

    public string Body { get; set; } = null!;

    public string ExampleCode { get; set; } = null!;

    public string PreparedOutput { get; set; } = null!;

    public short EstimatedMinutes { get; set; }

    public short SortOrder { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string PublicationStatus { get; set; } = null!;

    [Precision(3)]
    public DateTime UpdatedAtUtc { get; set; }

    [InverseProperty("ScopeLesson")]
    public virtual ICollection<Assessment> Assessments { get; set; } = new List<Assessment>();

    [InverseProperty("Lesson")]
    public virtual ICollection<LessonCompletion> LessonCompletions { get; set; } = new List<LessonCompletion>();

    [InverseProperty("Lesson")]
    public virtual ICollection<LessonResource> LessonResources { get; set; } = new List<LessonResource>();

    [ForeignKey("LevelId")]
    [InverseProperty("Lessons")]
    public virtual Level Level { get; set; } = null!;

    [ForeignKey("TopicId")]
    [InverseProperty("Lessons")]
    public virtual Topic Topic { get; set; } = null!;
}
