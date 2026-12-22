using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("Slug", Name = "UQ_Languages_1", IsUnique = true)]
[Index("Name", Name = "UQ_Languages_2", IsUnique = true)]
public partial class Language
{
    [Key]
    public int LanguageId { get; set; }

    [StringLength(40)]
    [Unicode(false)]
    public string Slug { get; set; } = null!;

    [StringLength(80)]
    public string Name { get; set; } = null!;

    [StringLength(600)]
    public string Description { get; set; } = null!;

    [StringLength(12)]
    [Unicode(false)]
    public string ContentReadinessCode { get; set; } = null!;

    [InverseProperty("Language")]
    public virtual ICollection<Course> Courses { get; set; } = new List<Course>();

    [InverseProperty("PreferredLanguage")]
    public virtual ICollection<StudentProfile> StudentProfiles { get; set; } = new List<StudentProfile>();

    [InverseProperty("Language")]
    public virtual ICollection<Topic> Topics { get; set; } = new List<Topic>();
}
