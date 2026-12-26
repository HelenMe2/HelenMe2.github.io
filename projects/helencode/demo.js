// Interactive HelenCode CLI simulator matching agent.py's exact ReAct loop format

(function () {
  const outputEl = document.getElementById("terminal-output");
  const nextBtn = document.getElementById("demo-next");
  const replayBtn = document.getElementById("demo-replay");
  const promptBar = document.getElementById("terminal-prompt-bar");
  const promptQuestion = document.getElementById("prompt-question");
  const allowBtn = document.getElementById("btn-allow");
  const denyBtn = document.getElementById("btn-deny");
  const statusEl = document.getElementById("demo-status");

  if (!outputEl || !nextBtn || !replayBtn || !promptBar) return;

  const INITIAL_STEPS = [
    {
      lines: [
        { cls: "term-banner", text: "🤖 HelenCode started! Model: qwen/qwen3.5-9b\nWorking directory: /Users/helenme/my-opencode\nType your request ('exit' to quit):" },
        { cls: "term-user", text: "You > Add a pytest unit test for safe_path() and run it" },
      ],
      status: "Step 0/4 — Request submitted to HelenCode. Click 'Next step' to watch the ReAct loop.",
    },
    {
      lines: [
        { cls: "term-step", text: "--- Step 1 ---" },
        { cls: "term-think", text: "💭 [Thinking]\nI should inspect the workspace first before writing any tests." },
        { cls: "term-tool", text: "🔧 [Tool Call] list_files({})" },
        { cls: "term-result", text: "📥 [Tool Result]\nagent.py" },
      ],
      status: "Step 1/4 — Listed workspace files (automatically skipping .git, __pycache__, node_modules).",
    },
    {
      lines: [
        { cls: "term-step", text: "--- Step 2 ---" },
        { cls: "term-think", text: "💭 [Thinking]\nLet me read agent.py to inspect safe_path() behavior and error messages." },
        { cls: "term-tool", text: "🔧 [Tool Call] read_file({'path': 'agent.py'})" },
        { cls: "term-result", text: "📥 [Tool Result]\ndef safe_path(path_str: str) -> Path:\n    target = (WORKDIR / path_str).resolve()\n    if WORKDIR not in target.parents and target != WORKDIR:\n        raise ValueError(f\"Access outside working directory is not allowed: {path_str}\")\n    return target" },
      ],
      status: "Step 2/4 — Read agent.py through safe_path() workspace jail.",
    },
    {
      lines: [
        { cls: "term-step", text: "--- Step 3 ---" },
        { cls: "term-think", text: "💭 [Thinking]\nsafe_path() blocks directory traversal like '../etc/passwd'. I'll write test_safe_path.py next." },
        { cls: "term-tool", text: "🔧 [Tool Call] write_file({'path': 'test_safe_path.py', 'content': 'import pytest\\nfrom agent import safe_path...'})" },
        { cls: "term-warn", text: "⚠️  About to write file: test_safe_path.py" },
      ],
      confirm: {
        question: "Allow? (y/n):",
        onAllow: [
          {
            lines: [
              { cls: "term-user", text: "Allow? (y/n): y" },
              { cls: "term-result", text: "📥 [Tool Result]\nWrote test_safe_path.py" },
              { cls: "term-step", text: "--- Step 4 ---" },
              { cls: "term-tool", text: "🔧 [Tool Call] run_command({'command': 'pytest -q'})" },
              { cls: "term-warn", text: "⚠️  About to run command: pytest -q" },
              { cls: "term-user", text: "Allow? (y/n): y" },
              { cls: "term-result", text: "📥 [Tool Result]\nExit code: 0\n2 passed in 0.04s" },
              { cls: "term-ai", text: "AI > Added test_safe_path.py covering valid relative paths and '../' traversal blocking. Both tests passed." },
            ],
            status: "Done — Approved write & test execution. Click 'Replay' to try denying instead.",
          },
        ],
        onDeny: [
          {
            lines: [
              { cls: "term-denied", text: "Allow? (y/n): n" },
              { cls: "term-result", text: "📥 [Tool Result]\nUser denied write" },
              { cls: "term-step", text: "--- Step 4 ---" },
              { cls: "term-ai", text: "AI > Understood — I didn't create test_safe_path.py. Let me know if you'd like me to print the test code here instead." },
            ],
            status: "Done — Human-in-the-loop guardrail stopped the file write cleanly. Click 'Replay' to try allowing.",
          },
        ],
      },
      status: "Step 3/4 — Paused at human-in-the-loop safety gate. Choose Allow (y) or Deny (n).",
    },
  ];

  let stepIndex = 0;
  let waitingForConfirm = false;
  let activeConfirm = null;

  function appendLines(lines) {
    lines.forEach(({ cls, text }) => {
      const div = document.createElement("div");
      div.className = `term-line ${cls}`;
      div.textContent = text;
      outputEl.appendChild(div);
    });
    outputEl.scrollTop = outputEl.scrollHeight;
  }

  function runNextStep() {
    if (waitingForConfirm || stepIndex >= INITIAL_STEPS.length) return;
    const step = INITIAL_STEPS[stepIndex];
    stepIndex += 1;
    appendLines(step.lines);
    if (statusEl) statusEl.textContent = step.status;

    if (step.confirm) {
      waitingForConfirm = true;
      activeConfirm = step.confirm;
      promptQuestion.textContent = step.confirm.question;
      promptBar.hidden = false;
      nextBtn.disabled = true;
    } else if (stepIndex >= INITIAL_STEPS.length) {
      nextBtn.disabled = true;
    }
  }

  function handleDecision(allowed) {
    if (!waitingForConfirm || !activeConfirm) return;
    const branch = allowed ? activeConfirm.onAllow : activeConfirm.onDeny;
    waitingForConfirm = false;
    activeConfirm = null;
    promptBar.hidden = true;
    branch.forEach((part) => {
      appendLines(part.lines);
      if (statusEl) statusEl.textContent = part.status;
    });
    nextBtn.disabled = true;
  }

  function resetDemo() {
    outputEl.innerHTML = "";
    stepIndex = 0;
    waitingForConfirm = false;
    activeConfirm = null;
    promptBar.hidden = true;
    nextBtn.disabled = false;
    // Show opening banner + prompt + Step 1 immediately so the terminal looks alive on first view
    runNextStep();
    runNextStep();
  }

  nextBtn.addEventListener("click", runNextStep);
  replayBtn.addEventListener("click", resetDemo);
  allowBtn.addEventListener("click", () => handleDecision(true));
  denyBtn.addEventListener("click", () => handleDecision(false));

  resetDemo();
})();
