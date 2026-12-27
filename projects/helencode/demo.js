// Interactive HelenMe CLI demo — PolyU DSAI late-night debugging edition (Helen's style)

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
        {
          cls: "term-banner",
          text:
            "🤖 HelenMe started! Model: qwen/qwen3.5-9b\n" +
            "Working directory: /Users/helenme/polyu-dsai-lab\n" +
            "No hard step limit — stops only on repeated loops, repeated errors, or Ctrl+C.\n" +
            "Type your request ('exit' to quit):",
        },
        {
          cls: "term-user",
          text: "You > It's 1am before my DSAI deadline. Check why my GPA predictor gives 4.30 for zero sleep, fix it, and run a sanity check.",
        },
      ],
      status: "Turn started — click 'Next step' to follow HelenMe's ReAct loop.",
    },
    {
      lines: [
        { cls: "term-step", text: "--- Step 1 ---" },
        {
          cls: "term-think",
          text: "💭 [Thinking]\nLate-night debugging rule #1: inspect the workspace first instead of guessing.",
        },
        { cls: "term-tool", text: "🔧 [Tool Call] list_files({})" },
        {
          cls: "term-result",
          text: "📥 [Tool Result]\ngpa_sim.py\nnotes_dsai1202.md\nmilk_tea_budget.csv",
        },
      ],
      status: "Step 1 — Listed workspace files (skipping .git, node_modules, __pycache__).",
    },
    {
      lines: [
        { cls: "term-step", text: "--- Step 2 ---" },
        {
          cls: "term-think",
          text: "💭 [Thinking]\nLet's read gpa_sim.py and see how zero sleep somehow earns a Dean's List.",
        },
        { cls: "term-tool", text: "🔧 [Tool Call] read_file({'path': 'gpa_sim.py'})" },
        {
          cls: "term-result",
          text:
            "📥 [Tool Result]\n" +
            "def predict_gpa(study_hrs: float, sleep_hrs: float) -> float:\n" +
            "    # TODO: admit that stress exists\n" +
            "    focus = 1.0 if sleep_hrs == 0 else min(1.0, sleep_hrs / 7.5)\n" +
            "    return round(min(4.3, 2.5 + study_hrs * 0.25 * focus), 2)",
        },
      ],
      status: "Step 2 — Inspected gpa_sim.py inside the safe_path() workspace jail.",
    },
    {
      lines: [
        { cls: "term-step", text: "--- Step 3 ---" },
        {
          cls: "term-think",
          text: "💭 [Thinking]\nFound the culprit: sleep_hrs == 0 sets focus = 1.0 instead of a fatigue penalty. I'll patch gpa_sim.py so pulling an all-nighter doesn't magically mint a 4.30.",
        },
        {
          cls: "term-tool",
          text: "🔧 [Tool Call] write_file({'path': 'gpa_sim.py', 'content': 'def predict_gpa(study_hrs, sleep_hrs): ...'})",
        },
        { cls: "term-warn", text: "⚠️  About to write file: gpa_sim.py" },
      ],
      confirm: {
        question: "Allow? (y/n):",
        onAllow: [
          {
            lines: [
              { cls: "term-user", text: "Allow? (y/n): y" },
              { cls: "term-result", text: "📥 [Tool Result]\nWrote gpa_sim.py" },
              { cls: "term-step", text: "--- Step 4 ---" },
              {
                cls: "term-think",
                text: "💭 [Thinking]\nNow run a quick sanity check comparing 0h vs 7h of sleep.",
              },
              {
                cls: "term-tool",
                text: "🔧 [Tool Call] run_command({'command': 'python3 -c \"from gpa_sim import predict_gpa; print(predict_gpa(8, 0), predict_gpa(8, 7))\"'})",
              },
              {
                cls: "term-warn",
                text: "⚠️  About to run command: python3 -c \"from gpa_sim import predict_gpa; print(predict_gpa(8, 0), predict_gpa(8, 7))\"",
              },
              { cls: "term-user", text: "Allow? (y/n): y" },
              { cls: "term-result", text: "📥 [Tool Result]\nExit code: 0\n3.1  4.25" },
              {
                cls: "term-ai",
                text: "HelenMe > Patched gpa_sim.py. Zero sleep now predicts 3.10 instead of 4.30; seven hours lands at 4.25. Data science verdict: go to sleep.",
              },
            ],
            status: "Done — Approved edit & sanity check. Click 'Replay' to try denying instead.",
          },
        ],
        onDeny: [
          {
            lines: [
              { cls: "term-denied", text: "Allow? (y/n): n" },
              { cls: "term-result", text: "📥 [Tool Result]\nUser denied write" },
              { cls: "term-step", text: "--- Step 4 ---" },
              {
                cls: "term-ai",
                text: "HelenMe > Fair enough — left gpa_sim.py untouched. Your zero-sleep 4.30 prophecy lives another night. Say the word if you just want the diff printed here.",
              },
            ],
            status: "Done — Human-in-the-loop gate stopped the write cleanly. Click 'Replay' to try allowing.",
          },
        ],
      },
      status: "Step 3 — Paused at y/n confirmation gate. Choose Allow (y) or Deny (n).",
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
    runNextStep();
    runNextStep();
  }

  nextBtn.addEventListener("click", runNextStep);
  replayBtn.addEventListener("click", resetDemo);
  allowBtn.addEventListener("click", () => handleDecision(true));
  denyBtn.addEventListener("click", () => handleDecision(false));

  resetDemo();
})();
