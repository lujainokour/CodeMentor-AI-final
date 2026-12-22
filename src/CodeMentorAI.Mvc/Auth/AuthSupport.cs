using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using Norgerman.Cryptography.Scrypt;

namespace CodeMentorAI.Mvc.Auth;

public sealed class AuthOptions
{
    public string SessionCookie { get; set; } = "cm_session";
    /// <summary>Allowed browser origins for state-changing API calls (scheme://host[:port]).</summary>
    public string[] Origins { get; set; } = [];
    public bool SecureCookies { get; set; }
    public int SessionAbsoluteMinutes { get; set; } = 12 * 60;
    public int SessionIdleMinutes { get; set; } = 120;
    public int ReauthWindowMinutes { get; set; } = 10;
    public double RateLimitScale { get; set; } = 1;
    /// <summary>Public site address used in emailed links, e.g. https://codementor.example. Required outside Development.</summary>
    public string PublicBaseUrl { get; set; } = "";
    /// <summary>New accounts must confirm their email before they can sign in. Needs a working Email section outside Development.</summary>
    public bool RequireEmailVerification { get; set; } = true;
}

public sealed class ApiException(int status, string code, string message, int? retryAfter = null) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
    public int? RetryAfter { get; } = retryAfter;
}

/// <summary>Fixed-window in-memory limiter (single process), same behaviour as the Node server.</summary>
public sealed class RateLimiter(AuthOptions options)
{
    private readonly ConcurrentDictionary<string, (int Count, DateTime ResetAt)> _buckets = new();
    public void Hit(string key, int limit, TimeSpan window)
    {
        var now = DateTime.UtcNow;
        var bucket = _buckets.AddOrUpdate(key, _ => (1, now + window), (_, b) => b.ResetAt <= now ? (1, now + window) : (b.Count + 1, b.ResetAt));
        if (bucket.Count > Math.Max(1, (int)Math.Round(limit * options.RateLimitScale)))
            throw new ApiException(429, "rate_limited", "Too many attempts. Wait a few minutes and try again.", (int)Math.Ceiling((bucket.ResetAt - now).TotalSeconds));
        if (_buckets.Count > 5000) foreach (var kv in _buckets.Where(k => k.Value.ResetAt <= now)) _buckets.TryRemove(kv.Key, out _);
    }
}

public static class PasswordRules
{
    public const int Min = 12, Max = 256;
    public static bool Valid(string? password) => password is { Length: >= Min and <= Max } && password.Trim().Length > 0;
}

/// <summary>scrypt hashing in the Node server's format: scrypt$N$r$p$salt$hash (base64url), NFKC-normalised password.</summary>
public static class PasswordHasher
{
    private const int N = 1 << 15, R = 8, P = 1, KeyLength = 32;
    private static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    private static byte[] FromB64(string s) { s = s.Replace('-', '+').Replace('_', '/'); return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '=')); }
    private static byte[] Derive(string password, byte[] salt, int n, int r, int p, int length) =>
        ScryptUtil.Scrypt(Encoding.UTF8.GetBytes(password.Normalize(NormalizationForm.FormKC)), salt, n, r, p, length);

    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        return string.Join('$', "scrypt", N, R, P, B64(salt), B64(Derive(password, salt, N, R, P, KeyLength)));
    }

    public static bool Verify(string password, string? stored)
    {
        var parts = stored?.Split('$');
        if (parts is not { Length: 6 } || parts[0] != "scrypt") return false;
        try
        {
            var expected = FromB64(parts[5]);
            var actual = Derive(password, FromB64(parts[4]), int.Parse(parts[1]), int.Parse(parts[2]), int.Parse(parts[3]), expected.Length);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch { return false; }
    }

    private static string? _dummy;
    /// <summary>Spent when the email is unknown so timing does not reveal which accounts exist.</summary>
    public static bool DummyVerify(string? password) { _dummy ??= Hash(Convert.ToBase64String(RandomNumberGenerator.GetBytes(18))); Verify(password ?? "", _dummy); return false; }
}

public static class Tokens
{
    public static string Random(int bytes) => B64Url(RandomNumberGenerator.GetBytes(bytes));
    public static string B64Url(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    public static string Sha256(string value) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    public static bool SafeEqual(string? a, string? b) => a is not null && b is not null && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));
}
