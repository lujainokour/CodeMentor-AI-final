using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("PreferredLanguageId", Name = "IX_StudentProfiles_PreferredLanguageId")]
public partial class StudentProfile
{
    [Key]
    public int UserId { get; set; }

    public int PreferredLanguageId { get; set; }

    [StringLength(20)]
    [Unicode(false)]
    public string ExperienceCode { get; set; } = null!;

    [StringLength(30)]
    [Unicode(false)]
    public string LearningGoalCode { get; set; } = null!;

    [Precision(3)]
    public DateTime UpdatedAtUtc { get; set; }

    [InverseProperty("User")]
    public virtual ICollection<AssessmentAttempt> AssessmentAttempts { get; set; } = new List<AssessmentAttempt>();

    [InverseProperty("Student")]
    public virtual ICollection<Enrollment> Enrollments { get; set; } = new List<Enrollment>();

    [ForeignKey("PreferredLanguageId")]
    [InverseProperty("StudentProfiles")]
    public virtual Language PreferredLanguage { get; set; } = null!;

    [ForeignKey("UserId")]
    [InverseProperty("StudentProfile")]
    public virtual User User { get; set; } = null!;
}
