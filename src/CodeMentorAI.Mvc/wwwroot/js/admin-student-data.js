(() => {
    // Server mode: real student accounts from SQL Server (no sample records). The "show test accounts" filter is applied by the pages.
    const server = window.cmAdminServer;
    if (server?.active) {
        let list = [], loadError = "";
        const load = () => {
            const data = server.get("students?includeTest=true", true);
            list = data.students.map(s => Object.freeze({ ...s, registered: true, server: true }));
            window.adminStudentData = Object.freeze(list);
        };
        try { load(); } catch (error) { loadError = "Student accounts could not be loaded from the server: " + error.message; window.adminStudentData = Object.freeze([]); }
        window.adminStudentStore = Object.freeze({
            server: true,
            get loadError() { return loadError; },
            setStatus(id, status, note) {
                if (!["enabled", "suspended"].includes(status)) throw new Error("Invalid student or account status.");
                server.put(`students/${encodeURIComponent(id)}/status`, { status, note: note || "" });
                load(); loadError = "";
            }
        });
        return;
    }
    const storageKey = "codementor-demo-admin-account-status";

    const baseStudents = [
        {
            id: "demo-001",
            name: "Maya Hassan",
            email: "maya@example.com",
            learningPath: "Python",
            languageId: "python",
            currentLevel: "Level 01",
            status: "enabled",
            lastActivity: "2026-10-10"
        },
        {
            id: "demo-002",
            name: "Omar Ali",
            email: "omar@example.com",
            learningPath: "Python",
            languageId: "python",
            currentLevel: "Level 02",
            status: "enabled",
            lastActivity: "2026-10-09"
        },
        {
            id: "demo-003",
            name: "Sara Khaled",
            email: "sara@example.com",
            learningPath: "Python",
            languageId: "python",
            currentLevel: "Level 01",
            status: "suspended",
            lastActivity: "2026-10-04"
        },
        {
            id: "demo-004",
            name: "Adam Nasser",
            email: "adam@example.com",
            learningPath: "Python",
            languageId: "python",
            currentLevel: "Level 03",
            status: "enabled",
            lastActivity: "2026-10-08"
        }
    ];

    let registryError = "";
    let registered = [];
    try { registered = window.platformStore?.getStudents() || []; } catch (error) { registryError = error.message; }
    const students = [...baseStudents.filter(s => !registered.some(r => r.email === s.email)), ...registered.map(s => ({id: s.id, name: s.name, email: s.email, learningPath: "Local student profile", languageId: "python", currentLevel: "See student learning records", status: s.status, lastActivity: s.createdAt.slice(0,10), registered: true}))];

    function readStatuses() {
        if (registryError) throw new Error(registryError);
        const stored = window.cmStorage.getItem(storageKey);

        if (stored === null) {
            return {};
        }

        const statuses = JSON.parse(stored);

        if (
            !statuses ||
            typeof statuses !== "object" ||
            Array.isArray(statuses)
        ) {
            throw new Error("Invalid account status data.");
        }

        Object.entries(statuses).forEach(([id, status]) => {
            const knownStudent = students.some(
                student => student.id === id
            );

            if (
                !knownStudent ||
                !["enabled", "suspended"].includes(status)
            ) {
                throw new Error("Invalid account status data.");
            }
        });

        return statuses;
    }

    function publishStudents(statuses) {
        window.adminStudentData = Object.freeze(
            students.map(student => Object.freeze({
                ...student,
                status: student.registered ? window.platformStore.getStudents().find(s => s.id === student.id).status : statuses[student.id] ?? student.status
            }))
        );
    }

    let loadError = "";

    try {
        publishStudents(readStatuses());
    } catch {
        loadError =
            "Saved demo account statuses could not be loaded. " +
            "The original sample statuses are shown.";

        publishStudents({});
    }

    window.adminStudentStore = Object.freeze({
        get loadError() {
            return loadError;
        },

        setStatus(id, status) {
            const student = students.find(item => item.id === id);

            if (
                !student ||
                !["enabled", "suspended"].includes(status)
            ) {
                throw new Error("Invalid student or account status.");
            }

            const statuses = readStatuses();
            if (student.registered) {
                window.platformStore.setStatus(id, status);
                publishStudents(statuses); loadError = ""; return;
            }
            statuses[id] = status;

            window.cmStorage.setItem(
                storageKey,
                JSON.stringify(statuses)
            );

            publishStudents(statuses);
            loadError = "";
        }
    });
})();
