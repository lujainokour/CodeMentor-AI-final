(() => {
    const message = document.getElementById(
        "student-details-message"
    );
    const content = document.getElementById(
        "student-details-content"
    );

    const students = window.adminStudentData;

    function showError(text) {
        content.hidden = true;
        message.textContent = text;
        message.classList.add("is-error");
    }

    if (!Array.isArray(students)) {
        showError(
            "Sample student data could not be loaded. Return to the student directory."
        );
        return;
    }

    const parameters = new URLSearchParams(window.location.search);
    const studentId = parameters.get("id");

    const student = students.find(
        item => item.id === studentId
    );

    if (!student) {
        showError(
            "Student not found. Open a student from the student directory."
        );
        return;
    }

    document.getElementById("student-page-title").textContent =
        student.name;

    document.getElementById("detail-name").textContent =
        student.name;

    document.getElementById("detail-email").textContent =
        student.email;

    document.getElementById("detail-id").textContent =
        student.id;

    document.getElementById("detail-path").textContent =
        student.learningPath;

    document.getElementById("detail-level").textContent =
        student.currentLevel;

    const status = document.getElementById("detail-status");

    status.className = `student-status is-${student.status}`;
    status.textContent =
        student.status === "enabled" ? "Enabled" : "Suspended";

    const activity = document.getElementById("detail-activity");

    activity.dateTime = student.lastActivity;
    activity.textContent = student.lastActivity;

    const accessDescription = document.getElementById(
        "detail-access-description"
    );

    const accountAction = document.getElementById(
        "detail-account-action"
    );

    const isSuspended = student.status === "suspended";

    accessDescription.textContent = isSuspended
        ? "This sample account is suspended. Restoring access would allow the student to use the platform again."
        : "This sample account is enabled. Suspending access would prevent the student from using the platform.";

    if (student.registered) accessDescription.textContent = isSuspended ? "This local student account is suspended. Restoring it allows sign-in and access to its saved work again." : "This registered local student account is enabled. Suspending it blocks sign-in and its existing workspace pages in this browser.";

    accountAction.textContent = isSuspended
        ? "Restore account access"
        : "Suspend account access";

    accountAction.href =
        `../admin/admin-account-access.html?id=${encodeURIComponent(student.id)}`;

    if (student.server) {
        accessDescription.textContent = isSuspended
            ? "This account is suspended: the student cannot sign in. Restoring access lets them sign in again; saved learning records are kept."
            : "This account is enabled. Suspending it blocks sign-in on every device and ends active sessions; saved learning records are kept.";
        try { renderServerDetails(window.cmAdminServer.get(`students/${encodeURIComponent(student.id)}`).student); }
        catch (error) { message.textContent = "Learning records could not be loaded: " + error.message; message.classList.add("is-error"); }
    }

    function renderServerDetails(detail) {
        const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
        const when = iso => iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Not recorded";
        if (detail.isTest) document.getElementById("detail-notice").textContent = "Automated test account (@example.test). Records loaded from the server.";
        activity.textContent = when(detail.lastSeenAt || student.lastActivityAt); activity.dateTime = detail.lastSeenAt || student.lastActivityAt || "";
        const progress = document.getElementById("detail-progress");
        if (progress) {
            progress.className = "admin-language-progress";
            progress.replaceChildren(node("h3", "Progress by language"));
            if (!detail.languages.length) progress.append(node("p", "No lessons or quizzes recorded yet."));
            else {
                const table = node("table", undefined, "student-table"); const head = node("tr");
                ["Language", "Lessons", "Quizzes passed", "Best quiz score", "Current level", "Last activity"].forEach(h => head.append(node("th", h)));
                const thead = node("thead"); thead.append(head); const body = node("tbody");
                detail.languages.forEach(l => {
                    const row = node("tr");
                    [`${l.language}${l.preferred ? " (chosen path)" : ""}`, `${l.lessonsCompleted} / ${l.lessonsTotal} (${l.percent}%)`, `${l.quizzesPassed} / ${l.levels}`, l.bestQuizScore == null ? "—" : `${Math.round(l.bestQuizScore)}%`, l.currentLevel, when(l.lastActivityAt)].forEach(v => row.append(node("td", v)));
                    body.append(row);
                });
                table.append(thead, body); const scroll = node("div", undefined, "student-table-scroll"); scroll.append(table); progress.append(scroll);
            }
            progress.append(node("p", `Code submissions recorded: ${detail.codeSubmissions}. Account created ${when(detail.createdAt)}.`, "dashboard-footnote"));
        }
        const projectSection = progress?.closest("section")?.nextElementSibling;
        if (projectSection) {
            projectSection.replaceChildren(node("h2", "Company applications"));
            if (!detail.applications.length) projectSection.append(node("p", "No applications to company opportunities yet."));
            else { const list = node("ul"); detail.applications.forEach(a => list.append(node("li", `${a.opportunity} · ${a.company} · ${a.status} · ${when(a.appliedAt)}`))); projectSection.append(list); }
            if (detail.statusHistory.length) { projectSection.append(node("h3", "Account access history")); const h = node("ul"); detail.statusHistory.forEach(x => h.append(node("li", `${when(x.at)} · ${x.status}${x.note ? " · " + x.note : ""}`))); projectSection.append(h); }
        }
    }

    document.title = `${student.name} | CodeMentor AI`;

    content.hidden = false;
})();
