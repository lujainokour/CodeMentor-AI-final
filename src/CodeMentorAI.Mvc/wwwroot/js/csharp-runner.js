/* C# executes only through the authenticated remote runner. There is no host or simulated fallback. */
(() => {
    "use strict";
    let pending;
    const ar = () => window.cmAccessibility?.preferences()?.interactionLanguage === "ar";
    const t = (english, arabic) => ar() ? arabic : english;

    const task = () => new URLSearchParams(location.search).get("task") || window.pythonCurriculum?.selected?.tasks?.[0] || "student-profile";
    async function execute(code, input = "", onStatus = () => {}, submit = false) {
        if (pending) throw new Error("A C# program is already running.");
        if (window.cmStorage?.activeLanguage() !== "csharp") throw new Error("Your language changed. Reload the workspace.");
        const controller = new AbortController(); pending = controller;
        try {
        const session = await fetch("/api/auth/status", {credentials:"same-origin",cache:"no-store",signal:controller.signal}).then(r=>r.json());
        if (window.cmStorage?.activeLanguage() !== "csharp") throw new Error("Your language changed. Reload the workspace.");
        if (session.user?.role !== "student") throw new Error("Sign in as a student before executing code.");
        const owner = session.user.id;
        onStatus("Running C#...");
            const response = await fetch("/api/code/csharp/execute", {method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":session.csrfToken},body:JSON.stringify({taskId:task(),code,input,submit}),signal:controller.signal});
            const data = await response.json();
            if (!response.ok) throw new Error(ar() ? ({execution_unavailable:"تشغيل C# غير متاح. يلزم تهيئة بيئة تنفيذ معزولة والتحقق منها.",level_locked:"أكمل المستويات السابقة أولًا.",execution_busy:"خدمة التنفيذ مشغولة. حاول لاحقًا.",execution_rate_limit:"انتظر قليلًا قبل تشغيل الكود مجددًا.",unknown_task:"التمرين المطلوب غير متاح.",invalid_code:"تحقق من الكود وحجم المدخلات."}[data.error?.code] || "تعذّر تشغيل C# عن بُعد. حاول لاحقًا.") : data.error?.message || "Remote C# execution failed.");
            const now = await fetch("/api/auth/status", {credentials:"same-origin",cache:"no-store",signal:controller.signal}).then(r=>r.json());
            if (now.user?.id !== owner || window.cmStorage?.activeLanguage() !== "csharp") throw new Error("Your account or language changed. Reload before continuing.");
            return data;
        } finally { if(pending===controller)pending = null; }
    }
    window.csharpRunner = Object.freeze({execute, submit:(code,input,onStatus)=>execute(code,input,onStatus,true),stop:()=>pending?.abort()});
    if (window.pythonCurriculum?.id === "csharp") {
        window.learningRunner = window.csharpRunner;
        const message = document.createElement("p"); message.className="form-message";message.setAttribute("role","status");
        document.querySelector(".coding-toolbar")?.before(message);
        let state = null, blocked = false;
        function updateStatus() {
            const unavailable = state?.available !== true;
            for (const id of ["run-code","submit-code"]) { const button=document.getElementById(id); if(button){if(unavailable)button.disabled=true;else if(blocked&&!pending)button.disabled=false;} }
            blocked=unavailable;
            message.lang=ar()?"ar":"en"; message.dir=ar()?"rtl":"ltr";
            message.textContent=state?.available ? t("C# runtime: ","بيئة تشغيل C#: ")+state.runtime : state?.failed ? t("C# execution status could not be checked. Your code is kept.","تعذّر التحقق من خدمة تشغيل C#. الكود محفوظ.") : t("C# execution requires a configured, verified isolated runtime. You can keep editing and saving your code.","تشغيل C# يحتاج إلى بيئة تنفيذ معزولة ومهيّأة. يمكنك متابعة كتابة الكود وحفظه.");
        }
        window.addEventListener("cm-accessibility-change", updateStatus);
        window.addEventListener("cm-accessibility-ready", updateStatus);
        (async()=>{
            try {
                const session=await fetch("/api/auth/status",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());
                if(session.user?.role!=="student")return;
                state=await fetch("/api/code/csharp/status",{credentials:"same-origin",headers:{"X-CSRF-Token":session.csrfToken},cache:"no-store"}).then(r=>r.json());
            }catch{state={available:false,failed:true};}
            updateStatus();
        })();
    }
})();
