(() => {
    "use strict";

    const MODEL = "openai/gpt-5.4-nano";
    const API_URL = "https://gen.pollinations.ai/v1/chat/completions";

    const MILO_LINES = {
        teach: "Hi! I am Milo. I landed with an empty notebook. What word will you teach me?",
        thinking: "Hmm… let me think about that.",
        questions:
            "Thank you! I have a few questions so I do not use your word in the wrong place.",
        attempts:
            "Now watch me try your word in three everyday moments. Stamp each one!",
        diary: "I wrote today's page in my diary. I hope I made you proud.",
        happy: "I know this word now! It is in my notebook for good.",
    };

    const widget = document.querySelector("polli-connect");
    const key = () => (widget && widget.apiKey ? widget.apiKey : null);
    const $ = (id) => document.getElementById(id);

    const state = {
        word: "",
        meaning: "",
        usage: "",
        example: "",
        questions: [],
        answers: [],
        attempts: [],
        corrections: [],
        stars: 0,
        round: 0,
        diaryLines: [],
        currentView: "teach",
    };

    function setView(view) {
        state.currentView = view;
        document.body.dataset.view = view;
        for (const panel of document.querySelectorAll("[data-panel]")) {
            panel.hidden = panel.dataset.panel !== view;
        }
        const order = ["teach", "questions", "attempts", "diary"];
        const activeIndex = order.indexOf(view);
        for (const item of document.querySelectorAll(".stepper li")) {
            const index = order.indexOf(item.dataset.step);
            item.classList.toggle("is-active", index === activeIndex);
            item.classList.toggle("is-done", index < activeIndex);
        }
        if (view !== "attempts") setMood(view === "diary" ? "happy" : "curious");
    }

    function setMood(mood) {
        document.body.dataset.mood = mood;
        $("milo").classList.toggle("is-thinking", mood === "thinking");
    }

    function say(text) {
        $("milo-line").textContent = text;
    }

    function updateStars() {
        const count = state.stars;
        $("star-count").textContent =
            count === 1 ? "1 star earned" : `${count} stars earned`;
    }

    function refreshAuth() {
        const node = $("milo-auth");
        const connected = Boolean(key());
        node.textContent = connected
            ? "Connected — your balance pays for Milo's thoughts."
            : "Connect with Pollinations above so Milo can think and talk.";
        node.classList.toggle("is-connected", connected);
    }

    function lessonSummary() {
        return state.word
            ? `“${state.word}” — ${state.meaning}`
            : "Empty for now.";
    }

    function updateNotebook() {
        $("milo-lesson").textContent = lessonSummary();
    }

    function lessonBlock() {
        const lines = [
            `Word or phrase: ${state.word}`,
            `Meaning: ${state.meaning}`,
            `When people say it: ${state.usage}`,
        ];
        if (state.example) lines.push(`Example sentence from the learner: ${state.example}`);
        if (state.answers.length) {
            lines.push("Answers to Milo's questions:");
            state.questions.forEach((question, index) => {
                lines.push(`Q: ${question}`);
                lines.push(`A: ${state.answers[index] || "(no answer)"}`);
            });
        }
        if (state.corrections.length) {
            lines.push("Corrections from the learner on earlier tries:");
            for (const note of state.corrections) lines.push(`- ${note}`);
        }
        return lines.join("\n");
    }

    function extractJson(text) {
        const cleaned = String(text || "")
            .replace(/```json/gi, "```")
            .replace(/```/g, "")
            .trim();
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start < 0 || end <= start) throw new Error("no JSON in reply");
        return JSON.parse(cleaned.slice(start, end + 1));
    }

    async function callMilo(system, userContent, maxTokens = 420) {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${key()}`,
            },
            body: JSON.stringify({
                model: MODEL,
                temperature: 0.6,
                max_tokens: maxTokens,
                messages: [
                    { role: "system", content: system },
                    { role: "user", content: userContent },
                ],
            }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error("empty reply");
        return text;
    }

    function needKey(statusId) {
        if (key()) return true;
        $(statusId).textContent =
            "Connect with Pollinations first — the button is at the top right.";
        refreshAuth();
        return false;
    }

    // ---------- Step 1: teach ----------
    $("teach-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = $("teach-status");
        const word = $("word").value.trim();
        const meaning = $("meaning").value.trim();
        const usage = $("usage").value.trim();
        const example = $("example").value.trim();
        if (!word || !meaning || !usage) {
            status.textContent = "Fill in the word, its meaning, and when to use it.";
            return;
        }
        if (!needKey("teach-status")) return;
        state.word = word;
        state.meaning = meaning;
        state.usage = usage;
        state.example = example;
        state.questions = [];
        state.answers = [];
        state.attempts = [];
        state.corrections = [];
        state.round = 0;
        updateNotebook();
        await askQuestions();
    });

    async function askQuestions() {
        const status = $("teach-status");
        const button = $("start-btn");
        button.disabled = true;
        status.textContent = "Milo is reading your lesson…";
        setMood("thinking");
        const system =
            "You are Milo, a friendly robot visitor from another planet who is learning a human dialect word. " +
            "You only know what the learner tells you. Ask short, concrete questions about the word so you can use it " +
            "correctly in everyday moments. Never invent facts about the learner's dialect or language. " +
            'Reply with only valid JSON: {"questions":["...","..."]} with 2 or 3 short questions.';
        try {
            const raw = await callMilo(
                system,
                `The learner wants to teach you this word:\n${lessonBlock()}\n\nAsk your 2 or 3 questions now.`,
            );
            const parsed = extractJson(raw);
            const questions = Array.isArray(parsed.questions)
                ? parsed.questions
                      .map((q) => String(q || "").trim())
                      .filter(Boolean)
                      .slice(0, 3)
                : [];
            if (!questions.length) throw new Error("no questions");
            state.questions = questions;
            status.textContent = "";
            say(MILO_LINES.questions);
            renderQuestions();
            setView("questions");
            setMood("curious");
        } catch (error) {
            status.textContent = "Milo could not think just now. Try again.";
            setMood("curious");
        } finally {
            button.disabled = false;
        }
    }

    function renderQuestions() {
        const holder = $("question-list");
        holder.textContent = "";
        state.questions.forEach((question, index) => {
            const wrap = document.createElement("div");
            wrap.className = "question";
            const label = document.createElement("label");
            label.htmlFor = `answer-${index}`;
            label.className = "question-text";
            label.textContent = `Milo asks: ${question}`;
            const area = document.createElement("textarea");
            area.id = `answer-${index}`;
            area.rows = 2;
            area.maxLength = 300;
            area.placeholder = "Your answer for Milo…";
            area.value = state.answers[index] || "";
            area.addEventListener("input", () => {
                state.answers[index] = area.value.trim();
            });
            wrap.append(label, area);
            holder.appendChild(wrap);
        });
        $("questions-status").textContent = "";
    }

    // ---------- Step 2: answers ----------
    $("answers-btn").addEventListener("click", async () => {
        const status = $("questions-status");
        const answers = state.questions.map((_, index) => {
            const area = $(`answer-${index}`);
            return area ? area.value.trim() : "";
        });
        if (answers.some((answer) => !answer)) {
            status.textContent = "Answer each question so Milo can try your word.";
            return;
        }
        if (!needKey("questions-status")) return;
        state.answers = answers;
        await runAttempts();
    });

    // ---------- Step 3: attempts ----------
    async function runAttempts() {
        const status = $("attempts-status");
        if (!needKey("attempts-status")) return;
        setView("attempts");
        setMood("thinking");
        say(MILO_LINES.thinking);
        $("attempt-list").textContent = "";
        $("attempts-error").hidden = true;
        $("attempts-loading").hidden = false;
        $("next-btn").hidden = true;
        status.textContent = "";
        $("attempts-title").textContent =
            state.round === 0 ? "Milo tries your word" : "Milo tries again";
        $("attempts-sub").innerHTML =
            "Read each moment. Stamp it <strong>Spot on</strong> if Milo used the word right, or <strong>Not quite</strong> and add a small note.";

        const system =
            "You are Milo, a friendly robot visitor from another planet learning a human dialect word. " +
            "Use the learner's lesson and answers. Do not invent facts about the dialect. " +
            "Write exactly 3 short attempts to use the word in three different, simple everyday situations. " +
            "Each sentence must use the word or phrase naturally and stay under 20 words. " +
            "If the learner gave corrections, follow them and avoid the old mistakes. " +
            'Reply with only valid JSON: {"attempts":[{"situation":"short scene name","sentence":"..."},...]}';
        const ask =
            state.round === 0
                ? "Try using this word in three everyday moments now."
                : "The learner stamped your last tries and wrote corrections. Try three new moments and follow the corrections.";
        try {
            const raw = await callMilo(
                system,
                `Lesson:\n${lessonBlock()}\n\n${ask}`,
            );
            const parsed = extractJson(raw);
            let attempts = Array.isArray(parsed.attempts) ? parsed.attempts : [];
            attempts = attempts
                .map((item) => ({
                    situation: String(item?.situation || "everyday moment").trim().slice(0, 60),
                    sentence: String(item?.sentence || "").trim(),
                    verdict: null,
                    correction: "",
                }))
                .filter((item) => item.sentence)
                .slice(0, 3);
            if (attempts.length < 2) throw new Error("not enough attempts");
            state.attempts = attempts;
            $("attempts-loading").hidden = true;
            setMood("curious");
            say(MILO_LINES.attempts);
            renderAttempts();
        } catch (error) {
            $("attempts-loading").hidden = true;
            $("attempts-error").hidden = false;
            setMood("curious");
            say("Oops, I dropped my pencil. Can you ask me to try again?");
        }
    }

    $("attempts-retry").addEventListener("click", () => runAttempts());

    function renderAttempts() {
        const holder = $("attempt-list");
        holder.textContent = "";
        const round = state.round + 1;
        state.attempts.forEach((attempt, index) => {
            const card = document.createElement("article");
            card.className = "attempt";
            if (attempt.verdict) card.classList.add(`is-${attempt.verdict}`);

            const head = document.createElement("div");
            head.className = "attempt-head";
            const badge = document.createElement("span");
            badge.className = "attempt-num";
            badge.textContent = `Try ${round}.${index + 1}`;
            const scene = document.createElement("span");
            scene.className = "attempt-scene";
            scene.textContent = attempt.situation;
            head.append(badge, scene);

            const quote = document.createElement("p");
            quote.className = "attempt-sentence";
            quote.textContent = attempt.sentence;

            const stampRow = document.createElement("div");
            stampRow.className = "stamps";
            const right = document.createElement("button");
            right.type = "button";
            right.className = "stamp stamp-right";
            right.textContent = "✓ Spot on";
            right.setAttribute("aria-pressed", String(attempt.verdict === "right"));
            const wrong = document.createElement("button");
            wrong.type = "button";
            wrong.className = "stamp stamp-wrong";
            wrong.textContent = "✎ Not quite";
            wrong.setAttribute("aria-pressed", String(attempt.verdict === "wrong"));
            stampRow.append(right, wrong);

            const note = document.createElement("div");
            note.className = "note";
            note.hidden = attempt.verdict !== "wrong";
            const noteLabel = document.createElement("label");
            noteLabel.className = "sr-only";
            noteLabel.htmlFor = `correction-${index}`;
            noteLabel.textContent = `What should Milo fix in try ${index + 1}?`;
            const noteInput = document.createElement("input");
            noteInput.id = `correction-${index}`;
            noteInput.type = "text";
            noteInput.maxLength = 200;
            noteInput.placeholder = "Small note: what should Milo fix? (optional)";
            noteInput.value = attempt.correction;
            noteInput.addEventListener("input", () => {
                attempt.correction = noteInput.value.trim();
            });
            note.append(noteLabel, noteInput);

            const setVerdict = (verdict) => {
                const wasRight = attempt.verdict === "right";
                attempt.verdict = verdict;
                if (verdict === "right" && !wasRight) state.stars += 1;
                if (verdict !== "right" && wasRight) state.stars = Math.max(0, state.stars - 1);
                updateStars();
                card.classList.toggle("is-right", verdict === "right");
                card.classList.toggle("is-wrong", verdict === "wrong");
                right.setAttribute("aria-pressed", String(verdict === "right"));
                wrong.setAttribute("aria-pressed", String(verdict === "wrong"));
                note.hidden = verdict !== "wrong";
                if (verdict === "wrong" && !noteInput.value) noteInput.focus();
                refreshAttemptsProgress();
            };
            right.addEventListener("click", () => setVerdict("right"));
            wrong.addEventListener("click", () => setVerdict("wrong"));

            card.append(head, quote, stampRow, note);
            holder.appendChild(card);
        });
        refreshAttemptsProgress();
    }

    function refreshAttemptsProgress() {
        const next = $("next-btn");
        if (!state.attempts.length) {
            next.hidden = true;
            return;
        }
        const judged = state.attempts.filter((attempt) => attempt.verdict).length;
        const total = state.attempts.length;
        if (judged < total) {
            next.hidden = true;
            $("attempts-status").textContent =
                judged === 0
                    ? "Stamp all three tries to continue."
                    : `${judged} of ${total} tries stamped.`;
            return;
        }
        const wrong = state.attempts.filter((attempt) => attempt.verdict === "wrong").length;
        next.hidden = false;
        if (wrong > 0) {
            next.textContent =
                wrong === 1
                    ? "Milo tries again with your note"
                    : "Milo tries again with your notes";
            $("attempts-status").textContent =
                "Milo will read your notes and try new moments.";
        } else {
            next.textContent = "Open Milo's diary";
            $("attempts-status").textContent = "All three are spot on. Milo is ready for the diary.";
        }
    }

    $("next-btn").addEventListener("click", async () => {
        const wrong = state.attempts.filter((attempt) => attempt.verdict === "wrong");
        if (wrong.length > 0) {
            state.corrections = wrong.map((attempt) => {
                const fix = attempt.correction.trim();
                return fix
                    ? `In "${attempt.sentence}" (${attempt.situation}): ${fix}`
                    : `In "${attempt.sentence}" (${attempt.situation}): the learner marked this use as not quite right. Use the word in a clearer, more natural everyday situation.`;
            });
            state.round += 1;
            await runAttempts();
        } else {
            await runDiary();
        }
    });

    // ---------- Step 4: diary ----------
    async function runDiary() {
        if (!needKey("diary-status")) return;
        setView("diary");
        setMood("thinking");
        $("diary-card").hidden = true;
        $("diary-stars").hidden = true;
        $("diary-error").hidden = true;
        $("diary-loading").hidden = false;
        $("again-btn").hidden = true;
        $("diary-status").textContent = "";
        const system =
            "You are Milo, a friendly robot visitor from another planet. Write a very short diary page " +
            "about the day you learned this word from the learner. First person, warm, playful, 3 short lines. " +
            "Use the word or phrase correctly and only facts from the lesson. Do not invent dialect facts. " +
            'Reply with only valid JSON: {"lines":["...","...","..."]}';
        try {
            const raw = await callMilo(
                system,
                `Lesson:\n${lessonBlock()}\n\nWrite today's diary page now.`,
                320,
            );
            const parsed = extractJson(raw);
            let lines = Array.isArray(parsed.lines)
                ? parsed.lines.map((line) => String(line || "").trim()).filter(Boolean)
                : [];
            if (!lines.length && typeof parsed.diary === "string") {
                lines = parsed.diary
                    .split(/\n+/)
                    .map((line) => line.trim())
                    .filter(Boolean);
            }
            lines = lines.slice(0, 4);
            if (!lines.length) throw new Error("empty diary");
            state.diaryLines = lines;
            $("diary-loading").hidden = true;
            renderDiary();
        } catch (error) {
            $("diary-loading").hidden = true;
            $("diary-error").hidden = false;
            setMood("curious");
            say("My diary page is stuck in my printer. Can you try again?");
        }
    }

    $("diary-retry").addEventListener("click", () => runDiary());

    function renderDiary() {
        const holder = $("diary-lines");
        holder.textContent = "";
        for (const line of state.diaryLines) {
            const p = document.createElement("p");
            p.textContent = line;
            holder.appendChild(p);
        }
        $("diary-card").hidden = false;
        const stars = $("diary-stars");
        const count = state.stars;
        stars.textContent =
            count === 0
                ? "Milo filled a page of its notebook."
                : `${"★".repeat(Math.min(count, 9))}  Milo earned ${count} ${count === 1 ? "star" : "stars"} with your word.`;
        stars.hidden = false;
        $("again-btn").hidden = false;
        setMood("happy");
        say(MILO_LINES.happy);
    }

    $("again-btn").addEventListener("click", () => {
        Object.assign(state, {
            word: "",
            meaning: "",
            usage: "",
            example: "",
            questions: [],
            answers: [],
            attempts: [],
            corrections: [],
            round: 0,
            diaryLines: [],
        });
        $("teach-form").reset();
        $("question-list").textContent = "";
        $("attempt-list").textContent = "";
        $("diary-lines").textContent = "";
        $("diary-card").hidden = true;
        $("diary-stars").hidden = true;
        $("teach-status").textContent = "";
        $("attempts-status").textContent = "";
        $("diary-status").textContent = "";
        updateNotebook();
        say(MILO_LINES.teach);
        setView("teach");
        setMood("curious");
        $("word").focus();
    });

    // ---------- wiring ----------
    for (const field of ["word", "meaning", "usage", "example"]) {
        $(field).addEventListener("input", () => {
            state[field] = $(field).value.trim();
            updateNotebook();
        });
    }

    setInterval(refreshAuth, 1000);
    refreshAuth();
    updateStars();
    updateNotebook();
    setView("teach");
})();
