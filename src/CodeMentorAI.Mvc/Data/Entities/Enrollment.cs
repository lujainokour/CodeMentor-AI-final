using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("CourseId", Name = "IX_Enrollments_CourseId")]
[Index("StudentId", "CourseId", Name = "UQ_Enrollments_1", IsUnique = true)]
public partial class Enrollment
{
    [Key]
    public int EnrollmentId { get; set; }

    public int StudentId { get; set; }

    public int CourseId { get; set; }

    [Precision(3)]
    public DateTime EnrolledAtUtc { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string ParticipationStatus { get; set; } = null!;

    [StringLength(20)]
    [Unicode(false)]
    public string EvidenceOrigin { get; set; } = null!;

    [InverseProperty("Enrollment")]
    public virtual ICollection<CodeSubmission> CodeSubmissions { get; set; } = new List<CodeSubmission>();

    [ForeignKey("CourseId")]
    [InverseProperty("Enrollments")]
    public virtual Course Course { get; set; } = null!;

    [InverseProperty("Enrollment")]
    public virtual ICollection<LessonCompletion> LessonCompletions { get; set; } = new List<LessonCompletion>();

    [ForeignKey("StudentId")]
    [InverseProperty("Enrollments")]
    public virtual StudentProfile Student { get; set; } = null!;

    [InverseProperty("Enrollment")]
    public virtual ICollection<TaskWorkspaceState> TaskWorkspaceStates { get; set; } = new List<TaskWorkspaceState>();
}
