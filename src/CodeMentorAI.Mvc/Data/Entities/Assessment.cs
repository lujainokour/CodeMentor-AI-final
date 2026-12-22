using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("ScopeCourseId", Name = "IX_Assessments_ScopeCourseId")]
[Index("ScopeLessonId", Name = "IX_Assessments_ScopeLessonId")]
[Index("ScopeLevelId", Name = "IX_Assessments_ScopeLevelId")]
[Index("LogicalCode", "VersionNo", Name = "UQ_Assessments_1", IsUnique = true)]
public partial class Assessment
{
    [Key]
    public int AssessmentId { get; set; }

    [StringLength(100)]
    [Unicode(false)]
    public string LogicalCode { get; set; } = null!;

    public short VersionNo { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string Kind { get; set; } = null!;

    public int? ScopeCourseId { get; set; }

    public int? ScopeLevelId { get; set; }

    public int? ScopeLessonId { get; set; }

    [StringLength(200)]
    public string Title { get; set; } = null!;

    [Column(TypeName = "decimal(5, 2)")]
    public decimal? PassPercent { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string PublicationStatus { get; set; } = null!;

    [InverseProperty("Assessment")]
    public virtual ICollection<AssessmentAttempt> AssessmentAttempts { get; set; } = new List<AssessmentAttempt>();

    [InverseProperty("Assessment")]
    public virtual ICollection<Question> Questions { get; set; } = new List<Question>();

    [ForeignKey("ScopeCourseId")]
    [InverseProperty("Assessments")]
    public virtual Course? ScopeCourse { get; set; }

    [ForeignKey("ScopeLessonId")]
    [InverseProperty("Assessments")]
    public virtual Lesson? ScopeLesson { get; set; }

    [ForeignKey("ScopeLevelId")]
    [InverseProperty("Assessments")]
    public virtual Level? ScopeLevel { get; set; }
}
