using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("ParentTopicId", Name = "IX_Topics_ParentTopicId")]
[Index("LanguageId", "Code", Name = "UQ_Topics_1", IsUnique = true)]
public partial class Topic
{
    [Key]
    public int TopicId { get; set; }

    public int LanguageId { get; set; }

    public int? ParentTopicId { get; set; }

    [StringLength(80)]
    [Unicode(false)]
    public string Code { get; set; } = null!;

    [StringLength(160)]
    public string Name { get; set; } = null!;

    [InverseProperty("ParentTopic")]
    public virtual ICollection<Topic> InverseParentTopic { get; set; } = new List<Topic>();

    [ForeignKey("LanguageId")]
    [InverseProperty("Topics")]
    public virtual Language Language { get; set; } = null!;

    [InverseProperty("Topic")]
    public virtual ICollection<Lesson> Lessons { get; set; } = new List<Lesson>();

    [ForeignKey("ParentTopicId")]
    [InverseProperty("InverseParentTopic")]
    public virtual Topic? ParentTopic { get; set; }

    [InverseProperty("Topic")]
    public virtual ICollection<Question> Questions { get; set; } = new List<Question>();

    [ForeignKey("TopicId")]
    [InverseProperty("Topics")]
    public virtual ICollection<CodingTask> Tasks { get; set; } = new List<CodingTask>();
}
