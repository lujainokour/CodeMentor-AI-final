using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data.Entities;

[Keyless]
public partial class VSubmissionOutcome
{
    public int SubmissionId { get; set; }

    public int EnrollmentId { get; set; }

    public int TaskId { get; set; }

    [StringLength(12)]
    [Unicode(false)]
    public string EvaluationStatus { get; set; } = null!;

    [StringLength(20)]
    [Unicode(false)]
    public string EvidenceOrigin { get; set; } = null!;

    public int? ExpectedCaseCount { get; set; }

    public int? ExecutedCaseCount { get; set; }

    public int? PassedCaseCount { get; set; }

    public int? FailedCaseCount { get; set; }

    public int? NotRunCaseCount { get; set; }

    public bool? AllTestsPassed { get; set; }
}
