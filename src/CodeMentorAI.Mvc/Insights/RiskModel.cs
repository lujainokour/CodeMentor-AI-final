using System.Buffers.Binary;
using System.Security.Cryptography;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

namespace CodeMentorAI.Mvc.Insights;

/// <summary>
/// The trained "at risk" model (AI/codementor_risk.onnx): a scikit-learn pipeline of StandardScaler + LogisticRegression exported to ONNX.
/// Predictions run in ONNX Runtime. For explanations the scaler and coefficients are read from the same file, so the reasons
/// shown always match the model that made the prediction: contribution of a feature = coefficient × standardized value.
/// Pilot model: trained on simulated learning data, test AUC 0.676. It flags students to look at; it does not judge them.
/// </summary>
public sealed class RiskModel : IDisposable
{
    public const string Version = "risk-lr-2026-12-pilot-c3";
    public const string Sha256 = "7bc9929de25c81fd6c8c017f5d580988133c0a60165679a9badf4d1ddc1c171e";
    public const double Threshold = 0.3793;

    /// <summary>Model inputs, in the exact order the model was trained with.</summary>
    public static readonly string[] Features =
    [
        "active_days", "events", "lessons_completed", "check_attempts", "check_accuracy", "first_try_rate", "code_submissions",
        "code_pass_rate", "quiz_attempts", "best_quiz_score", "hints_used", "days_since_last", "activity_trend", "experience"
    ];

    private readonly InferenceSession _session;
    private readonly object _gate = new();
    public float[] Offset { get; }       // training mean of each feature
    public float[] Scale { get; }        // 1 / training standard deviation
    public float[] RiskCoefficients { get; }   // coefficients of class 1 (at risk)
    public float RiskIntercept { get; }

    public RiskModel()
    {
        using var stream = typeof(RiskModel).Assembly.GetManifestResourceStream("CodeMentorAI.Mvc.AI.codementor_risk.onnx")
            ?? throw new InvalidOperationException("AI/codementor_risk.onnx is not embedded in the build.");
        using var copy = new MemoryStream(); stream.CopyTo(copy); var bytes = copy.ToArray();
        if (Convert.ToHexStringLower(SHA256.HashData(bytes)) != Sha256) throw new InvalidOperationException("AI/codementor_risk.onnx does not match the trained model (sha256).");
        (Offset, Scale, RiskCoefficients, RiskIntercept) = ReadParameters(bytes);
        _session = new InferenceSession(bytes);
    }

    /// <summary>Probability that each student is at risk (class 1), computed by ONNX Runtime.</summary>
    public float[] Predict(IReadOnlyList<float[]> rows)
    {
        if (rows.Count == 0) return [];
        var data = new float[rows.Count * Features.Length];
        for (var i = 0; i < rows.Count; i++)
        {
            if (rows[i].Length != Features.Length) throw new ArgumentException($"Each row needs {Features.Length} features.");
            rows[i].CopyTo(data, i * Features.Length);
        }
        var input = new DenseTensor<float>(data, [rows.Count, Features.Length]);
        lock (_gate)
        {
            using var results = _session.Run([NamedOnnxValue.CreateFromTensor("X", input)]);
            var probabilities = results.First(r => r.Name == "probabilities").AsTensor<float>();
            return Enumerable.Range(0, rows.Count).Select(i => probabilities[i, 1]).ToArray();
        }
    }

    public float Predict(float[] row) => Predict([row])[0];

    /// <summary>
    /// Keeps every input within ±3 standard deviations of the training data. A linear model extrapolates badly far outside the
    /// range it was trained on (one very busy day must not dominate the result), so values beyond that are clipped before predicting.
    /// </summary>
    public float[] Clip(float[] row) => row.Select((v, i) => Math.Clamp(v, Offset[i] - 3 / Scale[i], Offset[i] + 3 / Scale[i])).ToArray();

    /// <summary>Per-feature contribution to the at-risk score (log-odds). Positive values push towards "at risk".</summary>
    public double[] Contributions(float[] row) => Enumerable.Range(0, Features.Length).Select(i => (double)RiskCoefficients[i] * (row[i] - Offset[i]) * Scale[i]).ToArray();

    /// <summary>The same logistic function the ONNX graph applies; used by tests to prove the explanation matches the model.</summary>
    public double ManualProbability(float[] row) => 1 / (1 + Math.Exp(-(Contributions(row).Sum() + RiskIntercept)));

    public void Dispose() => _session.Dispose();

    // ------------------------------------------------------------------ minimal ONNX (protobuf) reader for the two ai.onnx.ml nodes
    private static (float[] Offset, float[] Scale, float[] Coef, float Intercept) ReadParameters(byte[] model)
    {
        var graph = Fields(model).First(f => f.Number == 7).Bytes;
        float[]? offset = null, scale = null, coefficients = null, intercepts = null;
        foreach (var node in Fields(graph).Where(f => f.Number == 1).Select(f => f.Bytes))
            foreach (var attribute in Fields(node).Where(f => f.Number == 5).Select(f => Fields(f.Bytes)))
            {
                var name = System.Text.Encoding.UTF8.GetString(attribute.First(f => f.Number == 1).Bytes);
                var floats = attribute.Where(f => f.Number == 7).SelectMany(f => f.Floats).ToArray();
                switch (name)
                {
                    case "offset": offset = floats; break;
                    case "scale": scale = floats; break;
                    case "coefficients": coefficients = floats; break;
                    case "intercepts": intercepts = floats; break;
                }
            }
        var n = Features.Length;
        if (offset?.Length != n || scale?.Length != n || coefficients?.Length != 2 * n || intercepts?.Length != 2)
            throw new InvalidOperationException("The risk model does not have the expected scaler and linear classifier.");
        return (offset, scale, coefficients[n..], intercepts[1]);   // class 1 = at risk
    }

    private sealed record Field(int Number, byte[] Bytes, float[] Floats);

    private static List<Field> Fields(byte[] b)
    {
        var list = new List<Field>(); var i = 0;
        while (i < b.Length)
        {
            var key = Varint(b, ref i); var number = (int)(key >> 3); var wire = (int)(key & 7);
            switch (wire)
            {
                case 0: Varint(b, ref i); list.Add(new(number, [], [])); break;
                case 1: i += 8; list.Add(new(number, [], [])); break;
                case 2:
                    var length = (int)Varint(b, ref i); var bytes = b[i..(i + length)]; i += length;
                    list.Add(new(number, bytes, length % 4 == 0 ? Enumerable.Range(0, length / 4).Select(k => BinaryPrimitives.ReadSingleLittleEndian(bytes.AsSpan(k * 4))).ToArray() : []));
                    break;
                case 5: list.Add(new(number, [], [BinaryPrimitives.ReadSingleLittleEndian(b.AsSpan(i))])); i += 4; break;
                default: throw new InvalidOperationException("Unsupported protobuf wire type " + wire);
            }
        }
        return list;
    }

    private static ulong Varint(byte[] b, ref int i)
    {
        ulong result = 0; var shift = 0;
        while (true) { var x = b[i++]; result |= (ulong)(x & 0x7F) << shift; if ((x & 0x80) == 0) return result; shift += 7; }
    }
}
