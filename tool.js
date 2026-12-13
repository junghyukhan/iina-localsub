const runner = require("./runner.js");

function findExecutable(api) {
    const configured = String(api.preferences.get("executablePath") || "").trim();
    if (configured) return api.utils.resolvePath(configured);
    const managed = api.utils.resolvePath("@data/bin/localsub");
    return (
        [managed, "/opt/homebrew/bin/localsub", "/usr/local/bin/localsub"].find(
            path => path && api.utils.fileInPath(path),
        ) || null
    );
}

// Older external CLIs may not implement this query.
async function queryCapabilities(api, binary) {
    try {
        const result = await api.utils.exec(binary, ["--capabilities"]);
        if (result.status !== 0) return { state: "unknown" };
        const value = JSON.parse(result.stdout);
        if (
            !value ||
            value.schemaVersion !== 1 ||
            typeof value.localTranscriptionSupported !== "boolean"
        ) {
            return { state: "unknown" };
        }
        return { state: value.localTranscriptionSupported ? "supported" : "unsupported" };
    } catch (_) {
        return { state: "unknown" };
    }
}

// Preserve IINA's PID across lockf so the supervisor still detects app termination.
const lockedRunner = `export LOCALSUB_OWNER_PID="$PPID"
exec /usr/bin/lockf -k -t 0 "$1" /bin/sh -c "$2" localsub-runner "$3" "$4" "$5" "$6"`;

// Requires a private job directory. Write `cancel` there to stop the worker; failure may remove it.
async function transcribe(api, { directory, binary, input, language, lockPath }) {
    const args = [directory, binary, input, language];
    const invocation = lockPath
        ? ["-c", lockedRunner, "localsub-locked-runner", lockPath, runner, ...args]
        : ["-c", runner, "localsub-runner", ...args];
    const result = await api.utils.exec("/bin/sh", invocation, undefined, undefined, message => {
        api.console.log(String(message).trim());
    });
    if (result.status !== 0) {
        if (lockPath && result.status === 75) {
            throw new Error(
                "LocalSub is busy. Try again when generation or installation finishes.",
            );
        }
        const details = result.stderr?.trim() || `localsub exited with status ${result.status}.`;
        // LocalSub reserves exit codes 3 and 4 for single-file audio failures.
        if (result.status === 3 || result.status === 4) {
            api.console.error(details);
            throw new Error(
                result.status === 3 ? "No audio track found." : "Couldn’t read this file’s audio.",
            );
        }
        throw new Error(details);
    }
}

module.exports = { findExecutable, queryCapabilities, lockedRunner, transcribe };
