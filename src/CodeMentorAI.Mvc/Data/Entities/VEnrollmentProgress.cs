using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Keyless]
public partial class VEnrollmentProgress
{
    public int EnrollmentId { get; set; }

    public int StudentId { get; set; }

    public int CourseId { get; set; }

    public int? LessonCount { get; set; }

    public int? CompletedLessonCount { get; set; }

    public int? PassedTaskCount { get; set; }
}
