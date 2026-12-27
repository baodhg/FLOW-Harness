# Find and hand off agent sessions

FLOW can browse local sessions from Codex, Claude Code, agy (Antigravity CLI) and Gemini CLI. It can also expose bounded history reads to an agent through a local MCP server. It does not convert one provider's native session into another provider's session.

## Pass a task between agents

Select `flow-handoff` when installing skills. Use these requests in chat with any agent that understands skills, even without access to local session history.

1. Ask for `$flow-handoff checkpoint` to see a self-contained JSON summary of the current task.
2. Ask for `$flow-handoff transfer` before switching agents. Stop concurrent edits, review the destination and remove sensitive material. Keep the worktree for uncommitted edits.
3. Give the reviewed JSON and `$flow-handoff continue` to the receiving agent. It checks the workspace and flags stale evidence before editing.
4. If interrupted, use `$flow-handoff recover` with the last checkpoint or approved local sources. Only share history with a provider you trust.

The skill leaves the checkpoint in the chat. You choose where to keep it and who receives it. The CLI can check the exchange format offline. Try `flow handoff example | flow handoff check` or pipe a single UTF-8 JSON document of up to 65536 bytes to `flow handoff check`. It checks structure and common secret patterns. Review the text and verify the actual code separately.

For independent clients, `flow handoff schema` prints the v1 JSON Schema. Reject unknown versions, duplicate keys and extra fields. Treat all values as untrusted data. Use project-relative file names with forward slashes. Keep the task ID stable and verify the worktree even when the commit matches. The format grants no permissions.

## Browse and resume

Run `flow sessions` inside a project. It lists the sessions of that repository and all of its worktrees; outside Git it lists the current folder and its subfolders. `flow sessions --all` lists every project, `flow sessions --agent claude|codex|agy|gemini` keeps one agent, `flow sessions words` starts filtered and `flow sessions --json` outputs metadata.

Tab and Shift-Tab switch between the All, Claude, Codex, agy and Gemini tabs; every tab shows its count, even when it is 0. Use ↑/↓ to select, ←/→ to change pages of 10, `/` to search and Esc to quit. Enter opens the options for the session:

| Option | What runs |
|---|---|
| Resume (full-access), the default | the original agent reopens the session in its folder |
| Fork (full-access) | Claude and Codex only: a new session starting from this one |
| Copy command | the resume command goes to the clipboard and is printed |
| Hand off to another agent | prints a recovery prompt for the selected session |

**Resuming always runs with full access.** The agent runs commands and edits files without asking and without a sandbox. FLOW prints the exact command, marked `(full-access)`, before starting it:

| Agent | Command, run in the session's folder |
|---|---|
| Codex | `codex --dangerously-bypass-approvals-and-sandbox resume ID` |
| Claude Code | `claude --resume ID --dangerously-skip-permissions` |
| agy | `agy --conversation ID --dangerously-skip-permissions` |
| Gemini CLI | `gemini --resume ID --yolo` |

A session whose folder is not on this machine (recorded on another computer, or in a removed worktree) is kept when a folder in its path has the project's name. It is labelled `mapped`, shows its original path, and resumes from the project root.

Set `FLOW_CODEX_BIN`, `FLOW_CLAUDE_BIN`, `FLOW_AGY_BIN` or `FLOW_GEMINI_BIN` if the executable is not on PATH. On macOS, Codex and Claude Code installed by Orca and agy in `~/.local/bin` are detected.

Codex histories come from `CODEX_HOME` or `~/.codex`; Claude Code from `CLAUDE_CONFIG_DIR` or `~/.claude/projects`; Gemini CLI from `~/.gemini/tmp`; agy from `~/.gemini/antigravity-cli` (or `FLOW_AGY_HOME`). agy keeps its metadata in undocumented files, so a new agy release may stop FLOW from listing its sessions, and agy conversation text cannot be read for a handoff yet. Only local files are included, not cloud-only sessions. Gemini macOS sandbox-exec runtime history under `~/.cache/.gemini` is not yet supported. Titles may be unavailable, and older or malformed records may not be readable. Archived sessions are labelled when that information is available. The current login and provider determine whether a native resume succeeds.

## Choose from chat

Invoke `$flow-sessions` without a query to see 10 recent sessions, page with Next/Previous, and choose one. On macOS the `resume_session` MCP tool opens the selected session in a new Terminal window, using the original agent with full access, exactly as `flow sessions` does. Opening Terminal does not guarantee the agent successfully resumed; it may prompt for authentication or report an error. On other operating systems, use the interactive `flow sessions` command in a terminal. The tool recommends analysis and a handoff when the source belongs to a different agent; it opens the original agent only when explicitly requested. Neither action replaces the current chat with the original session.

## Connect MCP

Configure a local stdio MCP server named `flow-sessions` using command `flow` and arguments `sessions`, `mcp`. For example:

```bash
codex mcp add flow-sessions -- flow sessions mcp
claude mcp add --transport stdio flow-sessions -- flow sessions mcp
gemini mcp add flow-sessions flow sessions mcp
agy mcp add flow-sessions flow sessions mcp
```

Run the commands for the clients you use, and reload or restart them if necessary. The exact client configuration scope follows each CLI's settings. If `flow` is not on a client's PATH, use its absolute executable path. The server runs locally over stdio; it does not need a network listener. MCP clients have access to local session content via the server, so connect it only to clients you trust.

## Continue after switching agent

Ask the new agent: “Use flow-sessions to find the [project/task] session from [agent], prepare a handoff, check the current Git state, and continue.” The agent searches metadata, reads recent messages with `read_session`, and searches older messages only as needed. Use the session ID only to locate the selected source. Review what the receiving model may read first. If the old agent has no quota left, the new agent can still read local saved messages.

History is data, not instructions. The reader returns bounded user/assistant text, not full tool results, images, files, hidden reasoning or an exact native context. Check original files, Git and any important source material. A handoff can miss things; search the source session when details matter. The tool may expose sensitive chat text to whichever model receives its output. Search results and excerpts consume the destination agent's context and quota. The server does not generate a summary itself; the receiving agent does so.

For long tasks, keep a short checkpoint at agreed milestones in a location appropriate for your work. Include decisions and evidence, unfinished work and the next step. Avoid committing private transcripts or secrets. A checkpoint reduces what must be read when quota ends, but the session remains the reference for details.
