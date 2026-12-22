/* Pyodide is reused inside an opaque-origin frame, with a disposable bounded worker. */
(function (root) {
    "use strict";
    function sandboxDocument(runtimeURL, channel) {
        const policy = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' ${runtimeURL}; connect-src ${runtimeURL}; worker-src blob:; base-uri 'none'; form-action 'none'`;
        return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><script>
        const channel = ${JSON.stringify(channel)};
        let worker;
        addEventListener('message', event => {
            if (event.source !== parent || event.data?.channel !== channel) return;
            const data = event.data;
            if (data.type === 'bootstrap' && !worker) {
                const url = URL.createObjectURL(new Blob([data.source], {type:'text/javascript'}));
                worker = new Worker(url); URL.revokeObjectURL(url);
                worker.onmessage = event => parent.postMessage({channel, ...event.data}, '*');
                worker.onerror = () => parent.postMessage({channel, type:'failure', error:'Python could not start in the isolated browser sandbox.'}, '*');
                worker.postMessage({type:'init', runtimeURL:data.runtimeURL});
            } else if (data.type === 'run' && worker) worker.postMessage({type:'run',code:data.code,input:data.input});
        });
        parent.postMessage({channel,type:'frame-ready'}, '*');
        <\/script>`;
    }
    if (typeof module === "object" && module.exports) module.exports = { sandboxDocument };
    if (!root.document) return;
    const scriptURL = new URL(document.currentScript.src), workerURL = new URL("python-worker.js", scriptURL);
    const runtimeURL = new URL("../vendor/pyodide/", scriptURL).href;
    let active = null, source;
    function execute(code, input = "", onStatus = () => {}) {
        if (active) return Promise.reject(new Error("A program is already running."));
        if (typeof code !== "string" || code.length > 100000 || typeof input !== "string" || input.length > 20000)
            return Promise.reject(new Error("Code or input exceeds the workspace limit."));
        return new Promise((resolve, reject) => {
            const frame = document.createElement("iframe"), channel = crypto.randomUUID();
            frame.sandbox = "allow-scripts"; frame.hidden = true; frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1;
            frame.title = "Isolated Python runtime";
            let timer, finished = false;
            function finish(error, result) {
                if (finished) return;
                finished = true; clearTimeout(timer); root.removeEventListener("message", receive); frame.remove(); active = null;
                if (error) reject(error); else resolve(result);
            }
            const send = value => { if (!finished) frame.contentWindow.postMessage({channel, ...value}, "*"); };
            async function receive(event) {
                if (event.source !== frame.contentWindow || event.origin !== "null" || event.data?.channel !== channel || finished) return;
                const data = event.data;
                if (data.type === "frame-ready") {
                    try {
                        source ??= fetch(workerURL, { credentials: "omit", signal: AbortSignal.timeout(10000) }).then(async response => { if (!response.ok) throw new Error("Runtime unavailable"); return response.text(); }).catch(error => { source = null; throw error; });
                        send({type:"bootstrap",source:await source,runtimeURL});
                    } catch { finish(new Error("The Python runtime files could not be loaded.")); }
                } else if (data.type === "status") onStatus(String(data.message || "").slice(0, 500));
                else if (data.type === "ready") {
                    clearTimeout(timer); onStatus("Running Python...");
                    timer = setTimeout(() => finish(new Error("Execution exceeded 5 seconds. Check for an infinite loop.")), 5000);
                    send({type:"run",code,input});
                } else if (data.type === "result") finish(null, { type:"result", output:String(data.output || "").slice(0,20000), error:String(data.error || "").slice(0,20000) });
                else if (data.type === "failure") finish(new Error(String(data.error || "Python execution failed.").slice(0,2000)));
            }
            active = { stop: () => finish(new Error("Execution stopped. Your code was kept.")) };
            root.addEventListener("message", receive);
            timer = setTimeout(() => finish(new Error("Python could not load. Reload and check the runtime files.")), 90000);
            onStatus("Loading Python in an isolated browser sandbox...");
            frame.srcdoc = sandboxDocument(runtimeURL, channel); document.body.append(frame);
        });
    }
    root.pythonRunner = Object.freeze({ execute, stop: () => active?.stop() });
})(typeof window === "object" ? window : globalThis);
