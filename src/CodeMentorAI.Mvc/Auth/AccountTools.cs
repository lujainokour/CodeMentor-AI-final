using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Auth;

/// <summary>
/// Command-line account tools. They are the ONLY ways to create an Admin account or to bring legacy accounts over:
///   dotnet run -- --create-admin --email a@b.c --name "Full Name"            (password from CM_ADMIN_PASSWORD or a hidden prompt)
///   dotnet run -- --import-legacy-accounts <path to codementor.db>           (DRY RUN: counts only, emails masked, nothing written)
///   ... --apply --confirm-personal-data [--include-admins]                  (writes; both flags are required)
/// Nothing here runs from a web request; there is no endpoint that creates an admin.
/// </summary>
public static class AccountTools
{
    private static readonly Regex Email = new(@"^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$", RegexOptions.Compiled);
    private static readonly string[] Reserved = ["student@example.com", "admin@example.com", "company@example.com"];
    private static string? Arg(string[] args, string name) { var i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length && !args[i + 1].StartsWith("--") ? args[i + 1] : null; }
    private static string Mask(string email) { var at = email.IndexOf('@'); return at <= 1 ? "***" + email[Math.Max(at, 0)..] : email[0] + "***" + email[at..]; }

    private static string ReadPassword()
    {
        var env = Environment.GetEnvironmentVariable("CM_ADMIN_PASSWORD");
        if (!string.IsNullOrEmpty(env)) return env;
        if (Console.IsInputRedirected) throw new InvalidOperationException("Set CM_ADMIN_PASSWORD or run in an interactive terminal.");
        Console.Write("Admin password (hidden): "); var sb = new System.Text.StringBuilder();
        while (Console.ReadKey(intercept: true) is var k && k.Key != ConsoleKey.Enter) { if (k.Key == ConsoleKey.Backspace) { if (sb.Length > 0) sb.Length--; } else sb.Append(k.KeyChar); }
        Console.WriteLine(); return sb.ToString();
    }

    // ---------------- initial Admin ----------------
    public static async Task<int> CreateAdminAsync(IServiceProvider services, string[] args)
    {
        using var scope = services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var email = (Arg(args, "--email") ?? "").Trim().ToLowerInvariant(); var name = (Arg(args, "--name") ?? "").Trim();
        if (!Email.IsMatch(email) || email.Length > 254 || Reserved.Contains(email)) { Console.Error.WriteLine("ADMIN: a valid, non-reserved --email is required."); return 2; }
        if (name.Length is < 2 or > 160) { Console.Error.WriteLine("ADMIN: --name must be 2 to 160 characters."); return 2; }
        if (await db.Users.AnyAsync(u => u.Email == email)) { Console.Error.WriteLine("ADMIN: that email already has an account. Nothing was changed."); return 3; }
        if (await db.Users.AnyAsync(u => u.RoleCode == "Admin" && u.AccountStatus == "Enabled" && u.Email != CurriculumSeeder.OwnerEmail) && !args.Contains("--allow-additional"))
        { Console.Error.WriteLine("ADMIN: an enabled Admin already exists. Use --allow-additional to add another."); return 3; }
        string password; try { password = ReadPassword(); } catch (InvalidOperationException e) { Console.Error.WriteLine("ADMIN: " + e.Message); return 2; }
        if (!PasswordRules.Valid(password) || password.Length < 14) { Console.Error.WriteLine("ADMIN: the password must be 14 to 256 characters."); return 2; }
        var now = DateTime.UtcNow; now = new DateTime(now.Ticks - now.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
        var user = new User { Email = email, FullName = name, RoleCode = "Admin", AccountStatus = "Enabled", CreatedAtUtc = now };
        db.UserCredentials.Add(new UserCredential { User = user, PublicId = Guid.NewGuid(), PasswordHash = PasswordHasher.Hash(password), WebAuthnUserId = Tokens.Random(32), UpdatedAtUtc = now, EmailVerifiedAtUtc = now });
        await db.SaveChangesAsync();
        db.AuthAudit.Add(new AuthAuditEntry { UserId = user.UserId, Event = "admin.bootstrap", Outcome = "success", Reason = "cli", CreatedAtUtc = now }); await db.SaveChangesAsync();
        Console.WriteLine($"ADMIN: created {Mask(email)} (role Admin). The password was not stored anywhere except as a scrypt hash.");
        return 0;
    }

    // ---------------- legacy accounts ----------------
    private sealed record Legacy(string PublicId, string Email, string Name, string Role, int? Age, string Status, string PasswordHash, string WebAuthnUserId, long CreatedAt);

    public static async Task<int> ImportLegacyAsync(IServiceProvider services, string[] args)
    {
        var path = Arg(args, "--import-legacy-accounts");
        if (path is null || !File.Exists(path)) { Console.Error.WriteLine("LEGACY: pass the path of the original codementor.db."); return 2; }
        bool apply = args.Contains("--apply"), consent = args.Contains("--confirm-personal-data"), includeAdmins = args.Contains("--include-admins");
        if (apply && !consent) { Console.Error.WriteLine("LEGACY: --apply also needs --confirm-personal-data (names, emails and ages are personal data)."); return 2; }

        // the original file is never opened: a private copy (with its WAL side files) is read instead
        var temp = Path.Combine(Path.GetTempPath(), "cm-legacy-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(temp);
        try
        {
            var copy = Path.Combine(temp, "legacy.db");
            foreach (var ext in new[] { "", "-wal", "-shm" }) if (File.Exists(path + ext)) File.Copy(path + ext, copy + ext);
            var rows = new List<Legacy>();
            using (var conn = new SqliteConnection($"Data Source={copy};Mode=ReadOnly;Pooling=False"))
            {
                conn.Open(); using var cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT public_id, email, display_name, role, age, status, password_hash, webauthn_user_id, created_at FROM users ORDER BY id";
                using var r = cmd.ExecuteReader();
                while (r.Read()) rows.Add(new Legacy(r.GetString(0), r.GetString(1).Trim().ToLowerInvariant(), r.GetString(2), r.GetString(3), r.IsDBNull(4) ? null : r.GetInt32(4), r.GetString(5), r.GetString(6), r.GetString(7), r.GetInt64(8)));
            }
            using var scope = services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var existing = (await db.Users.Select(u => u.Email).ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);
            int importable = 0, conflicts = 0, badHash = 0, badEmail = 0, adminsHeld = 0; var plan = new List<Legacy>();
            foreach (var l in rows)
            {
                if (!Email.IsMatch(l.Email) || l.Email.Length > 254 || Reserved.Contains(l.Email)) { badEmail++; continue; }
                var parts = l.PasswordHash.Split('$'); if (parts.Length != 6 || parts[0] != "scrypt") { badHash++; continue; }
                if (existing.Contains(l.Email)) { conflicts++; continue; }
                if (l.Role == "admin" && !includeAdmins) { adminsHeld++; continue; }
                if (l.Role is not ("student" or "company" or "admin")) { badEmail++; continue; }
                importable++; plan.Add(l);
            }
            Console.WriteLine($"LEGACY: {rows.Count} accounts read from a private copy of the file ({string.Join(", ", rows.GroupBy(r => r.Role).Select(g => g.Key + " " + g.Count()))}).");
            Console.WriteLine($"LEGACY: importable {importable}, email already exists in this database {conflicts}, unusable password hash {badHash}, invalid email/role {badEmail}, admins held back (need --include-admins) {adminsHeld}.");
            foreach (var l in plan.Take(5)) Console.WriteLine($"LEGACY: would import {Mask(l.Email)} as {l.Role}");
            if (!apply) { Console.WriteLine("LEGACY: dry run. Nothing was written. Re-run with --apply --confirm-personal-data to import."); return 0; }

            await using var tx = await db.Database.BeginTransactionAsync();
            foreach (var l in plan)
            {
                var created = DateTimeOffset.FromUnixTimeMilliseconds(l.CreatedAt).UtcDateTime; created = new DateTime(created.Ticks - created.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
                var user = new User { Email = l.Email, FullName = l.Name.Length > 160 ? l.Name[..160] : l.Name, RoleCode = l.Role == "student" ? "Student" : l.Role == "company" ? "Company" : "Admin", AccountStatus = l.Status == "active" ? "Enabled" : "Suspended", CreatedAtUtc = created };
                if (l.Role == "student" && l.Age is { } age) { user.ReportedAge = (byte)age; user.AgeRecordedAtUtc = created; }
                db.UserCredentials.Add(new UserCredential { User = user, PublicId = Guid.TryParse(l.PublicId, out var g) ? g : Guid.NewGuid(), PasswordHash = l.PasswordHash, WebAuthnUserId = l.WebAuthnUserId, UpdatedAtUtc = created, EmailVerifiedAtUtc = created });   // the hash is copied as it is: passwords are not changed
            }
            await db.SaveChangesAsync();
            db.AuthAudit.Add(new AuthAuditEntry { Event = "legacy.import", Outcome = "success", Reason = $"imported {plan.Count}", CreatedAtUtc = DateTime.UtcNow }); await db.SaveChangesAsync();
            await tx.CommitAsync();
            Console.WriteLine($"LEGACY: imported {plan.Count} accounts with their existing password hashes. Passkeys and sessions were not imported.");
            return 0;
        }
        finally { try { SqliteConnection.ClearAllPools(); Directory.Delete(temp, true); } catch { /* temp copy only */ } }
    }
}
