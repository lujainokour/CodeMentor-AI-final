using System.Net;
using System.Net.Sockets;
using CodeMentorAI.Mvc.Auth;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;

namespace CodeMentorAI.Mvc.Tests;

public class SmtpEmailTests
{
    [Fact]
    public async Task Mailbox_file_saved_while_the_site_runs_is_used_for_the_next_email()
    {
        var folder = Directory.CreateTempSubdirectory("cm-mail-").FullName;
        using var server = new TcpListener(IPAddress.Loopback, 0);
        server.Start();
        try
        {
            var config = new ConfigurationBuilder().AddJsonFile(new PhysicalFileProvider(folder), "email.json", optional: true, reloadOnChange: true).Build();
            await using var services = new ServiceCollection().AddLogging().Configure<EmailOptions>(config.GetSection("Email")).AddSingleton<IEmailSender, SmtpEmailSender>().BuildServiceProvider();
            var mail = services.GetRequiredService<IEmailSender>();
            Assert.False(mail.Configured);

            var port = ((IPEndPoint)server.LocalEndpoint).Port;
            await File.WriteAllTextAsync(Path.Combine(folder, "email.json"), $$"""{ "Email": { "Host": "127.0.0.1", "Port": {{port}}, "EnableSsl": false, "From": "CodeMentor AI <site@example.test>" } }""");
            for (var i = 0; i < 100 && !mail.Configured; i++) await Task.Delay(100);
            Assert.True(mail.Configured);

            var received = ReceiveAsync(server);
            await mail.SendAsync("student@example.test", "Confirm your CodeMentor AI email", "Open the link");
            var message = await received.WaitAsync(TimeSpan.FromSeconds(10));
            Assert.Contains("<student@example.test>", message);
            Assert.Contains("CodeMentor AI", message);
            Assert.Contains("Open the link", message);
        }
        finally { try { Directory.Delete(folder, true); } catch (IOException) { } }
    }

    // The smallest mail server that accepts one message.
    private static async Task<string> ReceiveAsync(TcpListener server)
    {
        using var client = await server.AcceptTcpClientAsync();
        using var reader = new StreamReader(client.GetStream());
        await using var writer = new StreamWriter(client.GetStream()) { NewLine = "\r\n", AutoFlush = true };
        var all = new System.Text.StringBuilder(); var inBody = false;
        await writer.WriteLineAsync("220 test");
        while (await reader.ReadLineAsync() is { } line)
        {
            all.AppendLine(line);
            if (inBody) { if (line != ".") continue; await writer.WriteLineAsync("250 ok"); return all.ToString(); }
            inBody = line == "DATA";
            await writer.WriteLineAsync(inBody ? "354 go" : "250 ok");
        }
        return all.ToString();
    }
}
