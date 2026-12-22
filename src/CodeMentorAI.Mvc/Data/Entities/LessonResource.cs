using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("LessonId", "SortOrder", Name = "UQ_LessonResources_1", IsUnique = true)]
public partial class LessonResource
{
    [Key]
    public int ResourceId { get; set; }

    public int LessonId { get; set; }

    [StringLength(200)]
    public string Title { get; set; } = null!;

    [StringLength(2048)]
    public string Url { get; set; } = null!;

    [StringLength(20)]
    [Unicode(false)]
    public string ResourceType { get; set; } = null!;

    [StringLength(40)]
    public string? ResourceLanguage { get; set; }

    public short SortOrder { get; set; }

    [ForeignKey("LessonId")]
    [InverseProperty("LessonResources")]
    public virtual Lesson Lesson { get; set; } = null!;
}
