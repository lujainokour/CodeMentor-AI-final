using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[PrimaryKey("EnrollmentId", "LessonId")]
[Index("LessonId", Name = "IX_LessonCompletions_LessonId")]
public partial class LessonCompletion
{
    [Key]
    public int EnrollmentId { get; set; }

    [Key]
    public int LessonId { get; set; }

    [Precision(3)]
    public DateTime? CompletedAtUtc { get; set; }

    [StringLength(16)]
    [Unicode(false)]
    public string CompletionMethod { get; set; } = null!;

    [StringLength(20)]
    [Unicode(false)]
    public string EvidenceOrigin { get; set; } = null!;

    [Precision(3)]
    public DateTime? ImportedAtUtc { get; set; }

    [ForeignKey("EnrollmentId")]
    [InverseProperty("LessonCompletions")]
    public virtual Enrollment Enrollment { get; set; } = null!;

    [ForeignKey("LessonId")]
    [InverseProperty("LessonCompletions")]
    public virtual Lesson Lesson { get; set; } = null!;
}
