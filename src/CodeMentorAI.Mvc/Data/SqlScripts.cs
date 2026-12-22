using System.Reflection;
using Microsoft.EntityFrameworkCore.Migrations;

namespace CodeMentorAI.Mvc.Data;

/// <summary>Runs the GO-delimited batches of an embedded .sql file inside a migration.</summary>
public static class SqlScripts
{
    public static void Run(MigrationBuilder migrationBuilder, string fileName)
    {
        var assembly = Assembly.GetExecutingAssembly();
        var resource = assembly.GetManifestResourceNames().Single(n => n.EndsWith(fileName, StringComparison.Ordinal));
        using var reader = new StreamReader(assembly.GetManifestResourceStream(resource)!);
        var batch = new List<string>();
        void Flush()
        {
            var sql = string.Join("\n", batch).Trim();
            if (sql.Length > 0) migrationBuilder.Sql(sql, suppressTransaction: false);
            batch.Clear();
        }
        string? line;
        while ((line = reader.ReadLine()) is not null)
        {
            if (line.Trim().Equals("GO", StringComparison.OrdinalIgnoreCase)) Flush(); else batch.Add(line);
        }
        Flush();
    }
}
