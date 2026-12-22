using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("CreatedByUserId", Name = "IX_Courses_CreatedByUserId")]
[Index("LanguageId", Name = "IX_Courses_LanguageId")]
[Index("Slug", Name = "UQ_Courses_1", IsUnique = true)]
public partial class Course
{
    [Key]
    public int CourseId { get; set; }

    public int LanguageId { get; set; }

    [StringLength(80)]
    [Unicode(false)]
    public string Slug { get; set; } = null!;

    [StringLength(200)]
    public string Title { get; set; } = null!;

    public string Description { get; set; } = null!;

    [StringLength(12)]
    [Unicode(false)]
    public string PublicationStatus { get; set; } = null!;

    public int? CreatedByUserId { get; set; }

    [Precision(3)]
    public DateTime CreatedAtUtc { get; set; }

    public byte[] ContentVersion { get; set; } = null!;

    [InverseProperty("ScopeCourse")]
    public virtual ICollection<Assessment> Assessments { get; set; } = new List<Assessment>();

    [ForeignKey("CreatedByUserId")]
    [InverseProperty("Courses")]
    public virtual User? CreatedByUser { get; set; }

    [InverseProperty("Course")]
    public virtual ICollection<Enrollment> Enrollments { get; set; } = new List<Enrollment>();

    [ForeignKey("LanguageId")]
    [InverseProperty("Courses")]
    public virtual Language Language { get; set; } = null!;

    [InverseProperty("Course")]
    public virtual ICollection<Level> Levels { get; set; } = new List<Level>();
}
