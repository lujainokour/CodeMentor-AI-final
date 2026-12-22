using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("Email", Name = "UQ_Users_1", IsUnique = true)]
public partial class User
{
    [Key]
    public int UserId { get; set; }

    [StringLength(254)]
    public string Email { get; set; } = null!;

    [StringLength(160)]
    public string FullName { get; set; } = null!;

    public byte? ReportedAge { get; set; }

    [Precision(3)]
    public DateTime? AgeRecordedAtUtc { get; set; }

    [StringLength(10)]
    [Unicode(false)]
    public string RoleCode { get; set; } = null!;

    [StringLength(12)]
    [Unicode(false)]
    public string AccountStatus { get; set; } = null!;

    [StringLength(256)]
    public string? ExternalAuthSubject { get; set; }

    [Precision(3)]
    public DateTime CreatedAtUtc { get; set; }

    [InverseProperty("CreatedByUser")]
    public virtual ICollection<Course> Courses { get; set; } = new List<Course>();

    [InverseProperty("User")]
    public virtual StudentProfile? StudentProfile { get; set; }
}
