using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Index("TaskId", "CaseNo", Name = "UQ_TaskTestCases_1", IsUnique = true)]
[Index("TaskId", "TestCaseId", Name = "UQ_TaskTestCases_2", IsUnique = true)]
public partial class TaskTestCase
{
    [Key]
    public int TestCaseId { get; set; }

    public int TaskId { get; set; }

    public short CaseNo { get; set; }

    public string InputText { get; set; } = null!;

    public string ExpectedOutput { get; set; } = null!;

    public bool IsPublic { get; set; }

    [InverseProperty("TaskTestCase")]
    public virtual ICollection<SubmissionTestResult> SubmissionTestResults { get; set; } = new List<SubmissionTestResult>();

    [ForeignKey("TaskId")]
    [InverseProperty("TaskTestCases")]
    public virtual CodingTask Task { get; set; } = null!;
}
