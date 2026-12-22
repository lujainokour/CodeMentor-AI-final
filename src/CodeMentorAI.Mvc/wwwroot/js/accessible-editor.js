(function (root) {
    "use strict";
    function offsetAtLine(code, line) {
        if (!Number.isInteger(line) || line < 1) return null;
        let offset = 0;
        for (let index = 1; index < line; index++) { const next = code.indexOf("\n", offset); if (next < 0) return null; offset = next + 1; }
        return offset;
    }
    function lineInfo(code, cursor) {
        const start = Math.max(0, Math.min(code.length, cursor));
        const line = code.slice(0, start).split("\n").length, offset = offsetAtLine(code, line);
        const text = code.slice(offset, code.indexOf("\n", offset) < 0 ? code.length : code.indexOf("\n", offset)).replace(/\r$/, "");
        const indent = text.match(/^[\t ]*/)[0];
        return { line, column: start - offset + 1, text, spaces: (indent.match(/ /g) || []).length, tabs: (indent.match(/\t/g) || []).length };
    }
    function symbolText(text, ar) {
        const symbols = {
            "?": ["question mark", "علامة استفهام"], "%": ["percent sign", "علامة النسبة المئوية"],
            "==": ["equals equals", "يساوي يساوي"], "!=": ["not equal", "لا يساوي"], ">=": ["greater than or equal", "أكبر من أو يساوي"], "<=": ["less than or equal", "أصغر من أو يساوي"],
            "&&": ["logical and", "و المنطقية"], "||": ["logical or", "أو المنطقية"], "=>": ["arrow", "سهم"],
            "{": ["open brace", "فتح قوس معقوف"], "}": ["close brace", "إغلاق قوس معقوف"], "(": ["open parenthesis", "فتح قوس"], ")": ["close parenthesis", "إغلاق قوس"],
            "[": ["open bracket", "فتح قوس مربع"], "]": ["close bracket", "إغلاق قوس مربع"], ";": ["semicolon", "فاصلة منقوطة"], ",": ["comma", "فاصلة"], ".": ["dot", "نقطة"],
            "=": ["equals", "يساوي"], "+": ["plus", "زائد"], "-": ["minus", "ناقص"], "*": ["asterisk", "نجمة"], "/": ["slash", "شرطة مائلة"],
            "<": ["less than", "أصغر من"], ">": ["greater than", "أكبر من"], '"': ["double quote", "علامة اقتباس مزدوجة"], "'": ["single quote", "علامة اقتباس مفردة"], ":": ["colon", "نقطتان"]
        };
        return text.replace(/==|!=|>=|<=|&&|\|\||=>|[{}()[\];,.=+*/%?<>"':-]/g, token => ` ${symbols[token][ar ? 1 : 0]} `).replace(/\s+/g, " ").trim();
    }
    function insertIndentation(editor) {
        if (editor.disabled || editor.readOnly) return false;
        editor.setRangeText("    ", editor.selectionStart, editor.selectionStart, "end"); return true;
    }
    const api = Object.freeze({ lineInfo, offsetAtLine, symbolText, insertIndentation });
    root.cmCodeNavigation = api;
    if (typeof module === "object" && module.exports) module.exports = api;
    if (!root.document) return;
    const mounted = new WeakMap(), updates = [];
    function mount(editor) {
        if (mounted.has(editor)) return;
        mounted.set(editor, true);
        const workspace = editor.id === "code-editor";
        const suffix = workspace ? "" : "-" + editor.id;
        let help = workspace ? document.getElementById("editor-help") : null;
        if (!help) { help = document.createElement("p"); help.id = "cm-editor-help" + suffix; help.className = "cm-accessibility-note"; }
        const descriptions = new Set((editor.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
        descriptions.add(help.id); editor.setAttribute("aria-describedby", [...descriptions].join(" "));

        const section = document.createElement("section"); section.className = "cm-editor-tools"; section.hidden = true;
        const heading = document.createElement("h3"); heading.id = "cm-editor-tools-title" + suffix; section.setAttribute("aria-labelledby", heading.id);
        const label = document.createElement("label"), line = document.createElement("input"); line.type = "number"; line.min = "1"; line.step = "1"; line.value = "1"; line.id = "cm-code-line" + suffix; label.htmlFor = line.id;
        const actions = document.createElement("div"); actions.className = "cm-editor-actions";
        const buttons = ["go", "describe", "indent"].map(action => { const button = document.createElement("button"); button.type = "button"; button.className = "button button-outline"; button.dataset.action = action; return button; });
        actions.append(line, ...buttons);
        const status = document.createElement("p"); status.className = "cm-editor-status"; status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
        section.append(heading, label, actions, status);
        if (workspace && editor.closest(".coding-editor-panel")) editor.closest(".coding-editor-panel").insertBefore(section, help);
        else { editor.insertAdjacentElement("afterend", section); section.append(help); }

        let ar = false;
        function describe() {
            const info = lineInfo(editor.value, editor.selectionStart);
            const spoken = root.cmAccessibility?.preferences().symbolVerbosity === "brief" ? info.text : symbolText(info.text, ar);
            status.replaceChildren(document.createTextNode(ar ? `السطر ${info.line}، العمود ${info.column}. المسافة البادئة: ${info.spaces} مسافات، ${info.tabs} علامات تبويب.\n` : `Line ${info.line}, column ${info.column}. Indentation: ${info.spaces} spaces, ${info.tabs} tabs.\n`));
            const source = document.createElement("span"); source.dir = "ltr"; source.lang = "en"; source.textContent = info.text; status.append(source);
            status.append(document.createTextNode(info.text ? (spoken !== info.text ? `\n${spoken}` : "") : (ar ? "سطر فارغ" : "Blank line")));
            status.lang = ar ? "ar" : "en"; status.dir = "auto";
        }
        buttons[0].addEventListener("click", () => {
            const offset = offsetAtLine(editor.value, Number(line.value));
            if (offset === null) { status.textContent = ar ? "اختر رقم سطر موجود في الكود." : "Choose a line that exists in your code."; return; }
            editor.focus(); editor.setSelectionRange(offset, offset); describe();
        });
        buttons[1].addEventListener("click", describe);
        buttons[2].addEventListener("click", () => { if (!insertIndentation(editor)) return; editor.dispatchEvent(new Event("input", { bubbles: true })); editor.focus(); describe(); });
        function update() {
            const preferences = root.cmAccessibility?.preferences(); ar = preferences?.interactionLanguage === "ar";
            section.hidden = preferences?.learningMode !== "accessible";
            section.lang = ar ? "ar" : "en"; section.dir = ar ? "rtl" : "ltr";
            heading.textContent = ar ? "التنقّل في الكود" : "Code navigation"; label.textContent = ar ? "رقم السطر" : "Line number";
            buttons.forEach((button, index) => { button.textContent = (ar ? ["انتقل إلى السطر", "وصف السطر الحالي", "إدراج مسافة بادئة"] : ["Go to line", "Describe current line", "Insert indentation"])[index]; });
            if (!section.hidden) help.textContent = ar ? "يبقى الكود من اليسار إلى اليمين. تنقّل بزر Tab واستخدم زر إدراج مسافة بادئة." : "Code remains left to right. Tab moves to the next control. Use Insert indentation to add four spaces.";
            else help.textContent = workspace && root.cmAccessibility?.confirmed() ? "Tab inserts four spaces; Escape then Tab moves focus out of the editor." : (workspace ? "Tab moves to the next control while learning preferences load." : "Tab moves to the next control. Your code remains left to right.");
            help.lang = !section.hidden && ar ? "ar" : "en"; help.dir = !section.hidden && ar ? "rtl" : "ltr";
            editor.dir = "ltr"; editor.lang = "en";
        }
        updates.push(update); update();
    }
    function scan() { document.querySelectorAll("#code-editor, #topic-exercise-code, #depth-try-code").forEach(mount); }
    function updateAll() { scan(); updates.forEach(update => update()); }
    root.addEventListener("cm-accessibility-change", updateAll); root.addEventListener("cm-accessibility-ready", updateAll);
    scan();
    // Lesson-depth editors are inserted after their curriculum data loads.
    if (root.MutationObserver && document.body) new root.MutationObserver(scan).observe(document.body, {childList:true, subtree:true});
})(typeof window === "object" ? window : globalThis);
