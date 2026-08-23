// Main Application Logic for HearU MVP

// Current application state
const state = {
  currentLessonId: null,
  searchQuery: "",
  activeCategory: "Все",
  isSimplerActive: false,
  quizSelections: [null, null, null, null, null], // Array of selected options (0-3) for 5 questions
  quizSubmitted: false,
  chatMessages: [], // Messages in the active chat { sender: 'user'|'assistant'|'system', text: string }
  isChatTyping: false,
  // State for interactive (step-by-step) lessons
  interactive: null
};

// Fresh interactive-lesson state (per lesson visit)
function makeInteractiveState() {
  return {
    currentStep: 0,        // 0-based index into the 5 steps
    gestureConfirmed: false,
    gestureIndex: 0,
    gesturePlaying: false,
    gestureSpeed: 1,       // 0.5 (slow) | 1 | 1.5 (fast)
    syntaxSlots: [null, null, null, null], // block ids placed in each ordered slot
    syntaxChecked: false,
    reactionAdded: {},     // { inputId: true }
    reactionComplete: false,
    flashFlipped: {},      // { cardIndex: true }
    microSelections: [null, null],
    microChecked: [false, false]
  };
}

// DOM Elements cache
let elements = {};

function initDOMElements() {
  elements = {
    app: document.getElementById("app"),
    // We will inject either the Library View or the Lesson View here
  };
}

// Initialize Application
window.addEventListener("DOMContentLoaded", () => {
  initDOMElements();
  
  // Set up Hash routing listener
  window.addEventListener("hashchange", handleRoute);
  
  // Initial routing
  handleRoute();
});

// Hash Routing Handler
function handleRoute() {
  const hash = window.location.hash || "#/";
  
  // Reset state variables when changing routes
  state.isSimplerActive = false;
  state.quizSelections = [null, null, null, null, null];
  state.quizSubmitted = false;
  state.chatMessages = [];
  state.isChatTyping = false;
  state.interactive = null;

  if (hash === "#/" || hash === "") {
    state.currentLessonId = null;
    renderLibraryPage();
  } else if (hash.startsWith("#/lesson/")) {
    const lessonId = hash.replace("#/lesson/", "");
    const lesson = LESSONS_DATA.find(l => l.id === lessonId);

    if (lesson) {
      state.currentLessonId = lessonId;

      // Interactive step-by-step lessons use a dedicated renderer
      if (lesson.lessonType === "interactive") {
        state.interactive = makeInteractiveState();
        renderInteractiveLesson(lesson);
        return;
      }

      renderLessonPage(lesson);
      // Initialize AI Assistant for the loaded lesson
      initAIAssistant(lesson);
    } else {
      // Fallback if lesson not found
      window.location.hash = "#/";
    }
  }
}

// ========================================================
// RENDER LIBRARY PAGE (MAIN SCREEN)
// ========================================================
function renderLibraryPage() {
  document.title = "Библиотека уроков | HearU";

  // Get all unique categories for filter tabs
  const categories = ["Все", ...new Set(LESSONS_DATA.map(l => l.category))];

  elements.app.innerHTML = `
    <div class="container">
      <section class="search-section">
        <h1 class="search-title">Библиотека уроков</h1>
        <p class="search-subtitle">Адаптированные уроки для глухих и слабослышащих учеников — физика (8 класс) и химия (7 класс)</p>
        
        <div class="search-box-container">
          <input type="text" id="search-input" class="search-input" placeholder="Поиск темы..." value="${state.searchQuery}">
        </div>
        
        <div class="filter-container" id="filter-tabs">
          ${categories.map(cat => `
            <button class="filter-btn ${state.activeCategory === cat ? 'active' : ''}" data-category="${cat}">
              ${cat}
            </button>
          `).join('')}
        </div>
      </section>
      
      <div class="lessons-grid" id="lessons-grid">
        <!-- Lesson cards will be rendered here -->
      </div>
    </div>
  `;

  // Bind Search input listener
  const searchInput = document.getElementById("search-input");
  searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim();
    updateLessonsList();
  });
  
  // Bind Filter tabs click listeners
  const filterTabs = document.getElementById("filter-tabs");
  filterTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;
    
    state.activeCategory = btn.dataset.category;
    
    // Update active tab styling
    filterTabs.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    
    updateLessonsList();
  });

  // Initial render of lessons list
  updateLessonsList();
}

// Filter and render lesson cards
function updateLessonsList() {
  const grid = document.getElementById("lessons-grid");
  if (!grid) return;
  
  const filtered = LESSONS_DATA.filter(lesson => {
    const matchesSearch = lesson.title.toLowerCase().includes(state.searchQuery.toLowerCase()) ||
                          lesson.shortDescription.toLowerCase().includes(state.searchQuery.toLowerCase());
    const matchesCategory = state.activeCategory === "Все" || lesson.category === state.activeCategory;
    return matchesSearch && matchesCategory;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="no-results">
        <p>Уроки по вашему запросу не найдены. Попробуйте изменить параметры поиска.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(lesson => `
    <div class="lesson-card" onclick="window.location.hash = '#/lesson/${lesson.id}'">
      <div class="card-top">
        <div class="card-category">${lesson.category}</div>
        <h2 class="card-title">${lesson.title}</h2>
        <p class="card-description">${lesson.shortDescription}</p>
      </div>
      <div class="card-bottom">
        <div class="card-status">
          <span class="status-dot"></span>
          <span>${lesson.status}</span>
        </div>
        <div class="card-action">
          <span>Читать</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
        </div>
      </div>
    </div>
  `).join('');
}

// ========================================================
// RENDER LESSON PAGE (DETAILED SCREEN)
// ========================================================
function renderLessonPage(lesson) {
  document.title = `${lesson.title} | Физика 8 класс | HearU`;
  
  // Retrieve correct version (Normal or Simpler)
  const content = state.isSimplerActive ? lesson.simplerVersion : lesson.normalVersion;

  elements.app.innerHTML = `
    <div class="container">
      <a class="back-link" onclick="window.location.hash = '#/'">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
        Вернуться в библиотеку
      </a>
      
      <div class="lesson-layout">
        <!-- Main Content Area -->
        <main class="lesson-main-content">
          
          <!-- Lesson Header -->
          <div class="lesson-header">
            <div class="lesson-meta-title">
              <span class="lesson-meta-category">${lesson.category}</span>
              <h2>${lesson.title}</h2>
            </div>
            
            <button id="toggle-simpler" class="toggle-simpler-btn ${state.isSimplerActive ? 'active' : ''}">
              <span class="toggle-icon">✨</span>
              <span class="toggle-text">${state.isSimplerActive ? 'Показать обычную версию' : 'Объяснить проще'}</span>
            </button>
          </div>

          <!-- Section 1: Simple Explanation -->
          <section class="lesson-section" id="section-explanation">
            <div class="section-label">Часть 1. Простое объяснение</div>
            <h3 class="section-title">Что это такое?</h3>
            <div class="explanation-text">
              ${content.simpleExplanation}
            </div>
          </section>

          <!-- Section 2: Core Ideas -->
          <section class="lesson-section" id="section-core-ideas">
            <div class="section-label">Часть 2. Основные идеи</div>
            <h3 class="section-title">Главные факты</h3>
            <div class="ideas-grid">
              ${content.coreIdeas.map(idea => `
                <div class="idea-box">
                  <div class="idea-title">${idea.title}</div>
                  <div class="idea-body">${idea.content}</div>
                </div>
              `).join('')}
            </div>
          </section>

          <!-- Section 3: Visual Explanation -->
          <section class="lesson-section" id="section-visual">
            <div class="section-label">Часть 3. Визуальное объяснение</div>
            <h3 class="section-title">Схема явления</h3>
            ${content.visualExplanation}
          </section>

          <!-- Section 4: Example -->
          <section class="lesson-section" id="section-example">
            <div class="section-label">Часть 4. Пример задачи</div>
            <h3 class="section-title">Разбор решения</h3>
            <div class="example-box">
              <div class="example-problem">
                <strong>Задача:</strong> ${content.example.problem}
              </div>
              <div class="example-solution-title">Пошаговое решение:</div>
              <ol class="example-steps">
                ${content.example.solutionSteps.map(step => `<li>${step}</li>`).join('')}
              </ol>
            </div>
          </section>

          <!-- Section 5: Quiz -->
          <section class="lesson-section" id="section-quiz">
            <div class="section-label">Часть 5. Проверка знаний</div>
            <h3 class="section-title">Мини-тест</h3>
            <p class="quiz-instructions">Ответьте на 5 вопросов ниже, чтобы проверить себя. Правильные ответы откроются после нажатия кнопки «Проверить ответы».</p>
            
            <div class="quiz-questions-list">
              ${lesson.quiz.map((q, qIndex) => `
                <div class="quiz-question-item" data-q-index="${qIndex}">
                  <div class="quiz-question-text">${qIndex + 1}. ${q.question}</div>
                  <div class="quiz-options-list">
                    ${q.options.map((opt, oIndex) => `
                      <button class="quiz-option-btn ${state.quizSelections[qIndex] === oIndex ? 'selected' : ''}" 
                              data-q="${qIndex}" data-o="${oIndex}" ${state.quizSubmitted ? 'disabled' : ''}>
                        ${opt}
                      </button>
                    `).join('')}
                  </div>
                  <div class="quiz-explanation-box" id="explanation-${qIndex}">
                    <strong>Объяснение:</strong> ${q.explanation}
                  </div>
                </div>
              `).join('')}
            </div>
            
            <div class="quiz-controls">
              <div class="quiz-result-summary" id="quiz-result-summary"></div>
              <button id="submit-quiz-btn" class="action-btn" disabled>
                Проверить ответы
              </button>
            </div>
          </section>

        </main>
        
        <!-- Sidebar AI Assistant Panel -->
        <aside class="assistant-panel" id="assistant-panel">
          <div class="assistant-header">
            <div class="assistant-avatar">🎓</div>
            <div>
              <div class="assistant-name">Помощник HearU</div>
              <div class="assistant-badge">Онлайн</div>
            </div>
          </div>
          
          <div class="chat-window" id="chat-window">
            <!-- Chat history messages will go here -->
          </div>
          
          <div class="quick-questions-container">
            <div class="quick-questions-title">Вопросы по этому уроку:</div>
            <div class="quick-questions-list" id="quick-questions">
              <!-- Quick question buttons will go here -->
            </div>
          </div>
          
          <div class="chat-input-bar">
            <input type="text" id="chat-input" class="chat-input" placeholder="Спросить ассистента по уроку..." />
            <button id="chat-send-btn" class="chat-send-btn">Спросить</button>
          </div>
        </aside>
      </div>
    </div>
    
    <!-- Floating mobile assistant trigger button -->
    <button class="mobile-chat-toggle" id="mobile-chat-toggle">
      💬
    </button>
  `;

  // Bind Toggle "Explain Simpler" button
  const toggleBtn = document.getElementById("toggle-simpler");
  toggleBtn.addEventListener("click", () => {
    state.isSimplerActive = !state.isSimplerActive;
    
    // Save quiz states to restore them after re-render
    const previousSelections = [...state.quizSelections];
    const previousSubmitted = state.quizSubmitted;
    
    // Smooth transition: we can trigger re-render
    renderLessonPage(lesson);
    
    // Restore states
    state.quizSelections = previousSelections;
    state.quizSubmitted = previousSubmitted;
    
    // Re-apply styles/classes for Quiz selections
    restoreQuizSelectionsUI(lesson);
    
    // Restore assistant panel
    initAIAssistant(lesson);
  });

  // Bind Option buttons inside Quiz
  const quizSection = document.getElementById("section-quiz");
  quizSection.addEventListener("click", (e) => {
    const optBtn = e.target.closest(".quiz-option-btn");
    if (!optBtn || state.quizSubmitted) return;

    const qIndex = parseInt(optBtn.dataset.q);
    const oIndex = parseInt(optBtn.dataset.o);

    // Save selection in state
    state.quizSelections[qIndex] = oIndex;

    // Redraw selected state for this question
    const questionItem = quizSection.querySelector(`.quiz-question-item[data-q-index="${qIndex}"]`);
    questionItem.querySelectorAll(".quiz-option-btn").forEach(btn => btn.classList.remove("selected"));
    optBtn.classList.add("selected");

    // Check if all 5 questions are answered to enable submission
    const allAnswered = state.quizSelections.every(sel => sel !== null);
    const submitBtn = document.getElementById("submit-quiz-btn");
    if (submitBtn) {
      submitBtn.disabled = !allAnswered;
    }
  });

  // Bind Submit Quiz button
  const submitQuizBtn = document.getElementById("submit-quiz-btn");
  submitQuizBtn.addEventListener("click", () => {
    checkQuizAnswers(lesson);
  });

  // Mobile assistant toggle behavior
  const mobileToggle = document.getElementById("mobile-chat-toggle");
  const assistantPanel = document.getElementById("assistant-panel");
  if (mobileToggle && assistantPanel) {
    mobileToggle.addEventListener("click", () => {
      assistantPanel.classList.toggle("mobile-visible");
      mobileToggle.textContent = assistantPanel.classList.contains("mobile-visible") ? "❌" : "💬";
    });
  }
}

// Restore option selections and check status after "Explain Simpler" toggle re-renders the page
function restoreQuizSelectionsUI(lesson) {
  const quizSection = document.getElementById("section-quiz");
  if (!quizSection) return;

  state.quizSelections.forEach((selIndex, qIndex) => {
    if (selIndex === null) return;
    
    const optBtn = quizSection.querySelector(`.quiz-option-btn[data-q="${qIndex}"][data-o="${selIndex}"]`);
    if (optBtn) {
      optBtn.classList.add("selected");
    }
  });

  const submitBtn = document.getElementById("submit-quiz-btn");
  const allAnswered = state.quizSelections.every(sel => sel !== null);
  
  if (submitBtn) {
    submitBtn.disabled = !allAnswered;
  }

  // If already submitted, trigger check UI immediately (without recalculating score)
  if (state.quizSubmitted) {
    showCheckedQuizUI(lesson);
  }
}

// Check the quiz answers, mark correct/incorrect, and show explanation boxes
function checkQuizAnswers(lesson) {
  state.quizSubmitted = true;
  showCheckedQuizUI(lesson);
}

function showCheckedQuizUI(lesson) {
  const quizSection = document.getElementById("section-quiz");
  if (!quizSection) return;

  let correctCount = 0;

  lesson.quiz.forEach((q, qIndex) => {
    const selectedIndex = state.quizSelections[qIndex];
    const correctIndex = q.correctIndex;

    const explanationBox = document.getElementById(`explanation-${qIndex}`);
    if (explanationBox) {
      explanationBox.style.display = "block";
    }

    // Color options
    q.options.forEach((opt, oIndex) => {
      const btn = quizSection.querySelector(`.quiz-option-btn[data-q="${qIndex}"][data-o="${oIndex}"]`);
      if (!btn) return;
      
      btn.disabled = true; // Disable further clicking

      if (oIndex === correctIndex) {
        btn.classList.add("correct");
        btn.classList.remove("selected");
      } else if (oIndex === selectedIndex) {
        btn.classList.add("incorrect");
        btn.classList.remove("selected");
      }
    });

    if (selectedIndex === correctIndex) {
      correctCount++;
    }
  });

  // Disable submit button, show score summary
  const submitBtn = document.getElementById("submit-quiz-btn");
  if (submitBtn) {
    submitBtn.style.display = "none";
  }

  const summary = document.getElementById("quiz-result-summary");
  if (summary) {
    summary.style.display = "block";
    summary.innerHTML = `
      Успешно пройдено! Результат: ${correctCount} из 5 правильных ответов (${Math.round((correctCount/5)*100)}%).<br>
      Ниже под каждым вопросом открылись подробные пояснения.
    `;
  }
}

// ========================================================
// AI ASSISTANT CHAT LOGIC (SIMULATED BOT)
// ========================================================
function initAIAssistant(lesson) {
  const chatWindow = document.getElementById("chat-window");
  const quickQuestionsList = document.getElementById("quick-questions");
  const chatInput = document.getElementById("chat-input");
  const chatSendBtn = document.getElementById("chat-send-btn");

  if (!chatWindow || !quickQuestionsList || !chatInput || !chatSendBtn) return;

  // Clear previous chat
  chatWindow.innerHTML = "";
  
  // Set initial welcome messages in state
  state.chatMessages = [
    { sender: "system", text: `Начало сессии по теме: ${lesson.title}` },
    { sender: "assistant", text: `Привет! Я твой личный помощник по уроку «${lesson.title}». Нажмите на готовый вопрос внизу или напишите свой вопрос. Я объясню формулы, определения или примеры более простым языком!` }
  ];

  // Render initial history
  state.chatMessages.forEach(msg => appendMessageDOM(msg.sender, msg.text));

  // Render quick questions list
  quickQuestionsList.innerHTML = lesson.aiAssistant.quickQuestions.map(q => `
    <button class="quick-question-pill">${q}</button>
  `).join('');

  // Bind click listeners to quick questions
  quickQuestionsList.querySelectorAll(".quick-question-pill").forEach(pill => {
    pill.addEventListener("click", () => {
      if (state.isChatTyping) return;
      handleUserQuery(pill.textContent, lesson);
    });
  });

  // Bind input message submit (enter key)
  chatInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter" && !state.isChatTyping) {
      const query = chatInput.value.trim();
      if (query) {
        chatInput.value = "";
        handleUserQuery(query, lesson);
      }
    }
  });

  // Bind input message submit (button click)
  chatSendBtn.addEventListener("click", () => {
    if (state.isChatTyping) return;
    const query = chatInput.value.trim();
    if (query) {
      chatInput.value = "";
      handleUserQuery(query, lesson);
    }
  });
}

function appendMessageDOM(sender, text) {
  const chatWindow = document.getElementById("chat-window");
  if (!chatWindow) return;

  const msgDiv = document.createElement("div");
  msgDiv.className = `chat-message ${sender}`;
  msgDiv.innerHTML = text;
  
  chatWindow.appendChild(msgDiv);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

// User submits query - trigger animations and answer searches
function handleUserQuery(query, lesson) {
  // 1. Add User message
  state.chatMessages.push({ sender: "user", text: query });
  appendMessageDOM("user", query);

  // 2. Lock input and show Typing indicator
  state.isChatTyping = true;
  setChatInterfaceLocked(true);
  
  const chatWindow = document.getElementById("chat-window");
  const typingDiv = document.createElement("div");
  typingDiv.className = "chat-message assistant typing-indicator-wrapper";
  typingDiv.id = "typing-indicator";
  typingDiv.innerHTML = `
    <div class="typing-indicator">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `;
  chatWindow.appendChild(typingDiv);
  chatWindow.scrollTop = chatWindow.scrollHeight;

  // 3. Simulate delay then output answer
  const delay = 600 + Math.random() * 600; // 0.6 to 1.2s delay
  setTimeout(() => {
    // Remove typing indicator
    const indicator = document.getElementById("typing-indicator");
    if (indicator) indicator.remove();

    // Get Answer
    const answer = searchAIResponse(query, lesson);

    // Add Assistant message
    state.chatMessages.push({ sender: "assistant", text: answer });
    appendMessageDOM("assistant", answer);

    state.isChatTyping = false;
    setChatInterfaceLocked(false);
  }, delay);
}

function setChatInterfaceLocked(locked) {
  const chatInput = document.getElementById("chat-input");
  const chatSendBtn = document.getElementById("chat-send-btn");
  const quickPills = document.querySelectorAll(".quick-question-pill");

  if (chatInput) chatInput.disabled = locked;
  if (chatSendBtn) chatSendBtn.disabled = locked;
  quickPills.forEach(pill => pill.disabled = locked);
}

// Search and match static QA entries
function searchAIResponse(query, lesson) {
  // Normalize user query (lowercase, clean symbols)
  let cleanQuery = query.toLowerCase()
                        .replace(/[?.,!;:]/g, "")
                        .replace(/\s+/g, " ")
                        .trim();

  const qna = lesson.aiAssistant.qna;
  
  // 1. Check direct match
  if (qna[cleanQuery]) {
    return qna[cleanQuery];
  }

  // 2. Check keyword overlaps
  const keys = Object.keys(qna);
  let bestMatch = null;
  let highestScore = 0;

  for (let key of keys) {
    // Simple heuristic: count matching words between the key and user query
    const keyWords = key.split(" ");
    const queryWords = cleanQuery.split(" ");
    let matchCount = 0;

    for (let qw of queryWords) {
      if (qw.length > 2 && keyWords.some(kw => kw.includes(qw) || qw.includes(kw))) {
        matchCount++;
      }
    }

    if (matchCount > highestScore) {
      highestScore = matchCount;
      bestMatch = key;
    }
  }

  // If we found a partial match with reasonable overlap
  if (highestScore > 0 && bestMatch) {
    return qna[bestMatch];
  }

  // 3. Custom Fallbacks based on key terminology
  if (cleanQuery.includes("формул") || cleanQuery.includes("найти")) {
    if (lesson.id === "ohms-law") {
      return qna["как найти напряжение из формулы закона ома?"];
    }
  }
  
  if (cleanQuery.includes("пример") || cleanQuery.includes("задач")) {
    return qna["объясни проще пример с оградой"] || "Я могу объяснить пример проще: посмотрите на шаги решения задачи в Части 4 урока. Мы взяли исходную формулу и подставили туда наши числовые значения, а затем посчитали ответ.";
  }

  // 4. Default Fallback
  return `
    <p>Я умею отвечать только на вопросы по теме этого урока: <strong>«${lesson.title}»</strong>.</p>
    <p>Пожалуйста, задайте вопрос с использованием терминов урока или выберите один из готовых вопросов:</p>
    <ul>
      ${lesson.aiAssistant.quickQuestions.map(q => `<li>${q}</li>`).join('')}
    </ul>
  `;
}


// ========================================================
// INTERACTIVE STEP-BY-STEP LESSON (Photosynthesis, etc.)
// ========================================================

const INTERACTIVE_STEPS = [
  { key: "gesture",  label: "Жесты",     icon: "🤟" },
  { key: "syntax",   label: "Синтаксис", icon: "🧩" },
  { key: "reaction", label: "Реакция",   icon: "⚗️" },
  { key: "cards",    label: "Словарь",   icon: "📇" },
  { key: "quiz",     label: "Проверка",  icon: "✅" }
];

// Module-level timer for the gesture auto-player
let gestureTimer = null;

// ---- Main renderer -------------------------------------------------------
function renderInteractiveLesson(lesson) {
  document.title = `${lesson.title} | ${lesson.category} | HearU`;
  const st = state.interactive;

  // Completion screen
  if (st.currentStep >= INTERACTIVE_STEPS.length) {
    renderInteractiveDone(lesson);
    return;
  }

  const totalSteps = INTERACTIVE_STEPS.length;
  const progressPct = Math.round((st.currentStep / totalSteps) * 100);

  elements.app.innerHTML = `
    <div class="container">
      <a class="back-link" onclick="window.location.hash = '#/'">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
        Вернуться в библиотеку
      </a>

      <div class="il-shell">
        <header class="il-header">
          <div class="il-header-top">
            <span class="lesson-meta-category">${lesson.category}</span>
            <span class="il-time">⏱ ~${lesson.intro.estMinutes} мин</span>
          </div>
          <h2>${lesson.title}</h2>
          <p class="il-goal">🎯 ${lesson.intro.goal}</p>
        </header>

        ${renderStepper(st.currentStep, progressPct)}

        <div class="il-stage" id="il-stage">
          ${renderStepBody(lesson, st.currentStep)}
        </div>

        ${renderStepNav(lesson, st.currentStep)}
      </div>
    </div>
  `;

  bindStepEvents(lesson, st.currentStep);
}

// ---- Stepper (progress) --------------------------------------------------
function renderStepper(currentStep, progressPct) {
  return `
    <div class="il-stepper">
      <div class="il-progress-track"><div class="il-progress-fill" style="width:${progressPct}%"></div></div>
      <div class="il-steps">
        ${INTERACTIVE_STEPS.map((s, i) => {
          const stateClass = i < currentStep ? "done" : (i === currentStep ? "current" : "upcoming");
          const clickable = i <= currentStep ? `data-goto="${i}"` : "";
          return `
            <button class="il-step ${stateClass}" ${clickable} ${i > currentStep ? "disabled" : ""} aria-current="${i === currentStep}">
              <span class="il-step-dot">${i < currentStep ? "✓" : s.icon}</span>
              <span class="il-step-label">${i + 1}. ${s.label}</span>
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

// ---- Navigation buttons --------------------------------------------------
function renderStepNav(lesson, step) {
  const isLast = step === INTERACTIVE_STEPS.length - 1;
  const canGo = canProceed(lesson, step);
  const nextLabel = isLast ? "Завершить урок" : "Дальше";
  const hint = canGo ? "" : `<span class="il-nav-hint">Выполните задание шага, чтобы продолжить</span>`;

  return `
    <div class="il-nav">
      <button class="il-btn il-btn-ghost" id="il-back" ${step === 0 ? "disabled" : ""}>← Назад</button>
      <div class="il-nav-right">
        ${hint}
        <button class="il-btn il-btn-primary" id="il-next" ${canGo ? "" : "disabled"}>
          ${nextLabel} ${isLast ? "🎉" : "→"}
        </button>
      </div>
    </div>
  `;
}

// ---- Gating logic --------------------------------------------------------
function canProceed(lesson, step) {
  const st = state.interactive;
  switch (step) {
    case 0: return st.gestureConfirmed;
    case 1: return st.syntaxChecked && syntaxAllCorrect(lesson);
    case 2: return st.reactionComplete;
    case 3: return true; // flashcards are free exploration
    case 4: return st.microChecked.every(Boolean);
    default: return true;
  }
}

// ---- Step body dispatcher ------------------------------------------------
function renderStepBody(lesson, step) {
  switch (step) {
    case 0: return renderGestureStep(lesson);
    case 1: return renderSyntaxStep(lesson);
    case 2: return renderReactionStep(lesson);
    case 3: return renderFlashcardsStep(lesson);
    case 4: return renderMicroQuizStep(lesson);
    default: return "";
  }
}

// ---- Common event binding ------------------------------------------------
function bindStepEvents(lesson, step) {
  // Stepper back-navigation
  document.querySelectorAll(".il-step[data-goto]").forEach(btn => {
    btn.addEventListener("click", () => goToStep(lesson, parseInt(btn.dataset.goto)));
  });

  const backBtn = document.getElementById("il-back");
  const nextBtn = document.getElementById("il-next");
  if (backBtn) backBtn.addEventListener("click", () => goToStep(lesson, step - 1));
  if (nextBtn) nextBtn.addEventListener("click", () => {
    if (!canProceed(lesson, step)) return;
    goToStep(lesson, step + 1);
  });

  // Step-specific bindings
  if (step === 0) bindGestureStep(lesson);
  if (step === 1) bindSyntaxStep(lesson);
  if (step === 2) bindReactionStep(lesson);
  if (step === 3) bindFlashcardsStep(lesson);
  if (step === 4) bindMicroQuizStep(lesson);
}

function goToStep(lesson, index) {
  if (gestureTimer) { clearInterval(gestureTimer); gestureTimer = null; }
  const st = state.interactive;
  st.currentStep = Math.max(0, index);
  if (st.currentStep === 0) st.gesturePlaying = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
  renderInteractiveLesson(lesson);
}


// ==========================================================================
// STEP 1 — GESTURE INPUT (РЖЯ)
// ==========================================================================
function renderGestureStep(lesson) {
  const g = lesson.gestureStep;
  const st = state.interactive;
  const cur = g.chain[st.gestureIndex];

  return `
    <div class="il-step-intro">
      <h3 class="il-step-title">🤟 ${g.title}</h3>
      <p class="il-step-sub">${g.subtitle}</p>
    </div>

    <div class="gesture-lab">
      <div class="gesture-stage">
        <div class="gesture-figure" id="gesture-figure">${gestureVisual(cur)}</div>
        <div class="gesture-caption">
          <span class="gesture-index" id="gesture-index">${st.gestureIndex + 1} / ${g.chain.length}</span>
          <span class="gesture-label" id="gesture-label">${cur.label}</span>
          <span class="gesture-hint" id="gesture-hint">${cur.hint}</span>
        </div>
      </div>

      <div class="gesture-chainbar" id="gesture-chainbar">
        ${g.chain.map((c, i) => `
          <button class="gesture-chip ${i === st.gestureIndex ? "active" : ""}" data-gindex="${i}">
            <span class="gesture-chip-num">${i + 1}</span>${c.label}
          </button>
        `).join('<span class="gesture-plus">+</span>')}
      </div>

      <div class="gesture-controls">
        <button class="il-btn il-btn-primary" id="gesture-play">▶ Показать всю цепочку</button>
        <div class="gesture-speed" role="group" aria-label="Скорость показа">
          <span class="gesture-speed-label">Скорость:</span>
          ${[["0.5","Медленно"],["1","Обычно"],["1.5","Быстро"]].map(([v, t]) => `
            <button class="speed-btn ${parseFloat(v) === st.gestureSpeed ? "active" : ""}" data-speed="${v}">${t}</button>
          `).join("")}
        </div>
      </div>

      <div class="gesture-task ${st.gestureConfirmed ? "done" : ""}" id="gesture-task">
        <span class="gesture-task-icon">${st.gestureConfirmed ? "✅" : "📝"}</span>
        <span class="gesture-task-text">${g.task}</span>
        <button class="il-btn ${st.gestureConfirmed ? "il-btn-ghost" : "il-btn-accent"}" id="gesture-confirm">
          ${st.gestureConfirmed ? "Готово ✓" : "Я повторил(а)"}
        </button>
      </div>
    </div>
  `;
}

// Visual for one gesture: real media if provided, else inline SVG illustration
function gestureVisual(item) {
  if (item.mediaUrl) {
    return `<img class="gesture-media" src="${item.mediaUrl}" alt="Жест: ${item.label}">`;
  }
  return gestureSVG(item.svgKey);
}

function speedToMs(speed) {
  if (speed === 0.5) return 1700;
  if (speed === 1.5) return 700;
  return 1100;
}

function updateGestureView(lesson) {
  const g = lesson.gestureStep;
  const st = state.interactive;
  const cur = g.chain[st.gestureIndex];
  const fig = document.getElementById("gesture-figure");
  const idx = document.getElementById("gesture-index");
  const lab = document.getElementById("gesture-label");
  const hint = document.getElementById("gesture-hint");
  if (fig) fig.innerHTML = gestureVisual(cur);
  if (idx) idx.textContent = `${st.gestureIndex + 1} / ${g.chain.length}`;
  if (lab) lab.textContent = cur.label;
  if (hint) hint.textContent = cur.hint;
  document.querySelectorAll("#gesture-chainbar .gesture-chip").forEach((chip, i) => {
    chip.classList.toggle("active", i === st.gestureIndex);
  });
}

function bindGestureStep(lesson) {
  const g = lesson.gestureStep;
  const st = state.interactive;
  const playBtn = document.getElementById("gesture-play");

  function stopPlay() {
    if (gestureTimer) { clearInterval(gestureTimer); gestureTimer = null; }
    st.gesturePlaying = false;
    if (playBtn) playBtn.innerHTML = "▶ Показать всю цепочку";
  }

  function startPlay() {
    st.gesturePlaying = true;
    st.gestureIndex = 0;
    updateGestureView(lesson);
    if (playBtn) playBtn.innerHTML = "⏸ Идёт показ…";
    if (gestureTimer) clearInterval(gestureTimer);
    gestureTimer = setInterval(() => {
      if (st.gestureIndex >= g.chain.length - 1) { stopPlay(); return; }
      st.gestureIndex++;
      updateGestureView(lesson);
    }, speedToMs(st.gestureSpeed));
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      if (st.gesturePlaying) stopPlay(); else startPlay();
    });
  }

  // Manual chip navigation
  document.querySelectorAll("#gesture-chainbar .gesture-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      stopPlay();
      st.gestureIndex = parseInt(chip.dataset.gindex);
      updateGestureView(lesson);
    });
  });

  // Speed toggle (restart playback if running)
  document.querySelectorAll(".speed-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      st.gestureSpeed = parseFloat(btn.dataset.speed);
      document.querySelectorAll(".speed-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      if (st.gesturePlaying) startPlay();
    });
  });

  // Confirm micro-task
  const confirmBtn = document.getElementById("gesture-confirm");
  if (confirmBtn) {
    confirmBtn.addEventListener("click", () => {
      st.gestureConfirmed = !st.gestureConfirmed;
      stopPlay();
      renderInteractiveLesson(lesson);
    });
  }
}

// ---- Inline SVG illustrations for the four signs -------------------------
// Stylised, self-contained motion cues (a placeholder for real РЖЯ footage).
function gestureSVG(key) {
  const frame = (inner) => `<svg viewBox="0 0 200 200" class="gesture-svg" role="img">
    <defs>
      <linearGradient id="gskin" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffe0c2"/><stop offset="1" stop-color="#f3b98c"/>
      </linearGradient>
    </defs>
    <circle cx="100" cy="100" r="96" fill="#eef2ff"/>
    ${inner}
  </svg>`;

  // Simple palm/hand glyph reused across gestures
  const hand = (x, y, rot) => `
    <g transform="translate(${x} ${y}) rotate(${rot})">
      <rect x="-22" y="-4" width="44" height="46" rx="18" fill="url(#gskin)" stroke="#e59f6d" stroke-width="2"/>
      <rect x="-20" y="-30" width="9" height="34" rx="4.5" fill="url(#gskin)" stroke="#e59f6d" stroke-width="1.5"/>
      <rect x="-9"  y="-36" width="9" height="40" rx="4.5" fill="url(#gskin)" stroke="#e59f6d" stroke-width="1.5"/>
      <rect x="2"   y="-34" width="9" height="38" rx="4.5" fill="url(#gskin)" stroke="#e59f6d" stroke-width="1.5"/>
      <rect x="13"  y="-28" width="9" height="32" rx="4.5" fill="url(#gskin)" stroke="#e59f6d" stroke-width="1.5"/>
    </g>`;

  if (key === "plant") {
    return frame(`
      <path d="M100 150 L100 96" stroke="#16a34a" stroke-width="7" stroke-linecap="round"/>
      <path d="M100 118 Q72 108 66 82 Q96 84 100 116 Z" fill="#22c55e"/>
      <path d="M100 108 Q128 96 136 70 Q104 74 100 106 Z" fill="#4ade80"/>
      ${hand(66, 150, -12)} ${hand(134, 150, 12)}
      <g stroke="#2563eb" stroke-width="4" stroke-linecap="round" fill="none">
        <path d="M52 96 L52 66" marker-end="url(#arrow)"/>
        <path d="M148 96 L148 66" marker-end="url(#arrow)"/>
      </g>
      <defs><marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#2563eb"/></marker></defs>`);
  }
  if (key === "sun") {
    return frame(`
      <circle cx="128" cy="60" r="26" fill="#facc15"/>
      <g stroke="#f59e0b" stroke-width="4" stroke-linecap="round">
        <path d="M128 20 L128 30"/><path d="M168 60 L158 60"/><path d="M156 32 L150 38"/><path d="M156 88 L150 82"/>
      </g>
      ${hand(96, 138, 6)}
      <path d="M96 112 L120 84" stroke="#e59f6d" stroke-width="10" stroke-linecap="round"/>
      <path d="M70 150 L70 100" stroke="#2563eb" stroke-width="4" stroke-linecap="round" marker-end="url(#arrow2)"/>
      <defs><marker id="arrow2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#2563eb"/></marker></defs>`);
  }
  if (key === "rays") {
    return frame(`
      <circle cx="100" cy="66" r="24" fill="#fde047"/>
      <g stroke="#f59e0b" stroke-width="5" stroke-linecap="round">
        <path d="M70 104 L60 140"/><path d="M100 108 L100 150"/><path d="M130 104 L140 140"/><path d="M84 106 L78 146"/><path d="M116 106 L122 146"/>
      </g>
      ${hand(100, 78, 180)}`);
  }
  if (key === "eat") {
    return frame(`
      <circle cx="100" cy="86" r="40" fill="#ffe0c2" stroke="#e59f6d" stroke-width="2"/>
      <circle cx="86" cy="80" r="4" fill="#334155"/><circle cx="114" cy="80" r="4" fill="#334155"/>
      <path d="M88 100 Q100 110 112 100" stroke="#c2410c" stroke-width="4" fill="none" stroke-linecap="round"/>
      <g transform="translate(100 128)">
        <circle cx="0" cy="0" r="14" fill="url(#gskin)" stroke="#e59f6d" stroke-width="2"/>
        <path d="M0 -14 L0 -30" stroke="#e59f6d" stroke-width="8" stroke-linecap="round"/>
      </g>
      <path d="M100 150 L100 112" stroke="#2563eb" stroke-width="4" stroke-linecap="round" marker-end="url(#arrow3)"/>
      <defs><marker id="arrow3" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#2563eb"/></marker></defs>`);
  }
  return frame(`<text x="100" y="108" text-anchor="middle" font-size="20" fill="#64748b">${key}</text>`);
}


// ==========================================================================
// STEP 2 — SENTENCE CONSTRUCTOR (syntax order)
// ==========================================================================
function renderSyntaxStep(lesson) {
  const s = lesson.syntaxStep;
  const st = state.interactive;

  // Lazily build a shuffled pool order once per visit
  if (!st.syntaxPool) {
    st.syntaxPool = shuffleArray(s.blocks.map(b => b.id));
  }

  const blockById = id => s.blocks.find(b => b.id === id);
  const placedIds = st.syntaxSlots.filter(Boolean);
  const poolIds = st.syntaxPool.filter(id => !placedIds.includes(id));
  const roles = ["Кто / Что?", "Что делают?", "Из чего?", "Условие"];

  return `
    <div class="il-step-intro">
      <h3 class="il-step-title">🧩 ${s.title}</h3>
      <p class="il-step-sub">${s.subtitle}</p>
    </div>

    <div class="syntax-lab">
      <div class="syntax-pool" id="syntax-pool">
        <div class="syntax-pool-label">Блоки — нажмите, чтобы поставить в цепочку:</div>
        <div class="syntax-pool-cards">
          ${poolIds.length ? poolIds.map(id => {
            const b = blockById(id);
            return `<button class="syntax-card color-${b.color}" data-block="${b.id}" draggable="true">
                      <span class="syntax-card-text">${b.text}</span>
                    </button>`;
          }).join("") : `<span class="syntax-pool-empty">Все блоки расставлены 👇</span>`}
        </div>
      </div>

      <div class="syntax-slots" id="syntax-slots">
        ${st.syntaxSlots.map((id, i) => {
          const b = id ? blockById(id) : null;
          let stateCls = "";
          if (st.syntaxChecked && b) stateCls = (b.position === i + 1) ? "slot-correct" : "slot-wrong";
          return `
            <div class="syntax-slot ${b ? "filled" : "empty"} ${stateCls}" data-slot="${i}">
              <span class="syntax-slot-num">${i + 1}</span>
              <span class="syntax-slot-role">${roles[i]}</span>
              <div class="syntax-slot-body">
                ${b ? `<button class="syntax-card color-${b.color} placed" data-placed="${i}">
                         <span class="syntax-card-text">${b.text}</span>
                       </button>`
                    : `<span class="syntax-slot-placeholder">Поставьте блок сюда</span>`}
              </div>
            </div>`;
        }).join('<div class="syntax-arrow">→</div>')}
      </div>

      <div class="syntax-actions">
        <div class="syntax-result" id="syntax-result">${syntaxResultBanner(lesson)}</div>
        <div class="syntax-buttons">
          <button class="il-btn il-btn-ghost" id="syntax-reset">Сбросить</button>
          <button class="il-btn il-btn-accent" id="syntax-check" ${placedIds.length === 4 ? "" : "disabled"}>Проверить</button>
        </div>
      </div>
    </div>
  `;
}

function syntaxAllCorrect(lesson) {
  const s = lesson.syntaxStep;
  const st = state.interactive;
  return st.syntaxSlots.every((id, i) => {
    const b = id ? s.blocks.find(x => x.id === id) : null;
    return b && b.position === i + 1;
  });
}

function syntaxResultBanner(lesson) {
  const st = state.interactive;
  if (!st.syntaxChecked) return "";
  if (syntaxAllCorrect(lesson)) {
    return `<div class="banner banner-success">✅ Верно! Порядок собран правильно: Кто/Что → Что делают → Из чего → Условие.</div>`;
  }
  return `<div class="banner banner-error">❌ Пока не так. Зелёные блоки на своих местах, красные — переставьте и проверьте снова.</div>`;
}

function bindSyntaxStep(lesson) {
  const st = state.interactive;

  const placeBlock = (blockId) => {
    if (st.syntaxSlots.includes(blockId)) return;
    const empty = st.syntaxSlots.findIndex(x => x === null);
    if (empty === -1) return;
    st.syntaxSlots[empty] = blockId;
    st.syntaxChecked = false;
    renderInteractiveLesson(lesson);
  };

  const removeFromSlot = (slotIndex) => {
    st.syntaxSlots[slotIndex] = null;
    st.syntaxChecked = false;
    renderInteractiveLesson(lesson);
  };

  // Click a pool card → place in next empty slot
  document.querySelectorAll("#syntax-pool .syntax-card").forEach(card => {
    card.addEventListener("click", () => placeBlock(card.dataset.block));
    card.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", card.dataset.block));
  });

  // Click a placed card → return it to the pool
  document.querySelectorAll(".syntax-card.placed").forEach(card => {
    card.addEventListener("click", () => removeFromSlot(parseInt(card.dataset.placed)));
  });

  // Drag & drop onto slots
  document.querySelectorAll(".syntax-slot").forEach(slot => {
    slot.addEventListener("dragover", (e) => { e.preventDefault(); slot.classList.add("drag-over"); });
    slot.addEventListener("dragleave", () => slot.classList.remove("drag-over"));
    slot.addEventListener("drop", (e) => {
      e.preventDefault();
      slot.classList.remove("drag-over");
      const blockId = e.dataTransfer.getData("text/plain");
      if (!blockId || st.syntaxSlots.includes(blockId)) return;
      const idx = parseInt(slot.dataset.slot);
      // If the target slot is taken, bump its block back to the pool
      st.syntaxSlots[idx] = blockId;
      st.syntaxChecked = false;
      renderInteractiveLesson(lesson);
    });
  });

  const checkBtn = document.getElementById("syntax-check");
  if (checkBtn) checkBtn.addEventListener("click", () => {
    st.syntaxChecked = true;
    renderInteractiveLesson(lesson);
  });

  const resetBtn = document.getElementById("syntax-reset");
  if (resetBtn) resetBtn.addEventListener("click", () => {
    st.syntaxSlots = [null, null, null, null];
    st.syntaxChecked = false;
    st.syntaxPool = shuffleArray(lesson.syntaxStep.blocks.map(b => b.id));
    renderInteractiveLesson(lesson);
  });
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // Guard: avoid the already-correct order for a better exercise
  if (a.join() === arr.join() && a.length > 1) { [a[0], a[1]] = [a[1], a[0]]; }
  return a;
}


// ==========================================================================
// STEP 3 — INTERACTIVE REACTION
// ==========================================================================
function renderReactionStep(lesson) {
  const r = lesson.reactionStep;
  const st = state.interactive;
  const added = st.reactionAdded;
  const done = st.reactionComplete;

  return `
    <div class="il-step-intro">
      <h3 class="il-step-title">⚗️ ${r.title}</h3>
      <p class="il-step-sub">${r.subtitle}</p>
    </div>

    <div class="reaction-lab">
      <div class="reaction-inputs" id="reaction-inputs">
        <div class="reaction-col-label">Исходные вещества</div>
        ${r.inputs.map(inp => `
          <button class="reaction-token ${added[inp.id] ? "used" : ""}" data-input="${inp.id}" draggable="${added[inp.id] ? "false" : "true"}">
            <span class="reaction-token-icon">${inp.icon}</span>
            <span class="reaction-token-text"><b>${inp.label}</b><em>${inp.formula}</em></span>
            ${added[inp.id] ? '<span class="reaction-token-check">✓</span>' : ''}
          </button>
        `).join("")}
      </div>

      <div class="reaction-plant-wrap">
        <div class="reaction-plant ${done ? "reacting" : ""}" id="reaction-plant">
          <div class="reaction-plant-emoji">${done ? "🌳" : "🌱"}</div>
          <div class="reaction-catalyst">🧪 Хлорофилл</div>
          <div class="reaction-absorbed">
            ${r.inputs.filter(i => added[i.id]).map(i => `<span class="absorbed-chip">${i.icon}</span>`).join("")}
          </div>
          <div class="reaction-drop-hint">${done ? "Реакция пошла!" : "Перетащите сюда 💧 ☀️ 🌫️"}</div>
        </div>
        <div class="reaction-arrow-big">${done ? "⬇ производит ⬇" : ""}</div>
      </div>

      <div class="reaction-outputs">
        <div class="reaction-col-label">Продукты</div>
        ${r.outputs.map(out => `
          <div class="reaction-product ${done ? "show" : "hidden"}" data-output="${out.id}">
            <span class="reaction-token-icon">${out.icon}</span>
            <span class="reaction-token-text"><b>${out.label}</b><em>${out.formula}</em></span>
          </div>
        `).join("")}
      </div>
    </div>

    ${renderReactionFormula(lesson)}

    <div class="reaction-actions">
      <button class="il-btn il-btn-ghost" id="reaction-reset">Сбросить реакцию</button>
    </div>
  `;
}

function renderReactionFormula(lesson) {
  const r = lesson.reactionStep;
  const st = state.interactive;
  const on = (key) => st.reactionAdded[key] ? "lit" : "";
  const prodOn = st.reactionComplete ? "lit" : "";

  return `
    <div class="reaction-formula">
      <div class="reaction-formula-label">Уравнение фотосинтеза</div>
      <div class="reaction-formula-row">
        ${r.formula.reactants.map(p => `<span class="fpart reactant ${on(p.key)}">${p.text}</span>`).join('<span class="fop">+</span>')}
        <span class="farrow">
          <span class="farrow-cond">${r.formula.condition}</span>
          <span class="farrow-line">→</span>
        </span>
        ${r.formula.products.map(p => `<span class="fpart product ${prodOn}">${p.text}</span>`).join('<span class="fop">+</span>')}
      </div>
    </div>
  `;
}

function bindReactionStep(lesson) {
  const r = lesson.reactionStep;
  const st = state.interactive;

  const addInput = (id) => {
    if (st.reactionAdded[id]) return;
    st.reactionAdded[id] = true;
    if (r.inputs.every(i => st.reactionAdded[i.id])) {
      st.reactionComplete = true;
    }
    renderInteractiveLesson(lesson);
  };

  document.querySelectorAll("#reaction-inputs .reaction-token").forEach(tok => {
    if (tok.classList.contains("used")) return;
    tok.addEventListener("click", () => addInput(tok.dataset.input));
    tok.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", tok.dataset.input));
  });

  const plant = document.getElementById("reaction-plant");
  if (plant) {
    plant.addEventListener("dragover", (e) => { e.preventDefault(); plant.classList.add("drag-over"); });
    plant.addEventListener("dragleave", () => plant.classList.remove("drag-over"));
    plant.addEventListener("drop", (e) => {
      e.preventDefault();
      plant.classList.remove("drag-over");
      const id = e.dataTransfer.getData("text/plain");
      if (id) addInput(id);
    });
  }

  const resetBtn = document.getElementById("reaction-reset");
  if (resetBtn) resetBtn.addEventListener("click", () => {
    st.reactionAdded = {};
    st.reactionComplete = false;
    renderInteractiveLesson(lesson);
  });
}


// ==========================================================================
// STEP 4 — FLASHCARDS (flip)
// ==========================================================================
function renderFlashcardsStep(lesson) {
  const f = lesson.flashcardsStep;
  const st = state.interactive;

  return `
    <div class="il-step-intro">
      <h3 class="il-step-title">📇 ${f.title}</h3>
      <p class="il-step-sub">${f.subtitle}</p>
    </div>

    <div class="flashcards-grid">
      ${f.cards.map((c, i) => `
        <div class="flashcard ${st.flashFlipped[i] ? "flipped" : ""}" data-card="${i}" tabindex="0" role="button" aria-label="Карточка: ${c.term}">
          <div class="flashcard-inner">
            <div class="flashcard-face flashcard-front">
              <span class="flashcard-icon">${c.icon}</span>
              <span class="flashcard-term">${c.term}</span>
              <span class="flashcard-flip-hint">Нажмите, чтобы перевернуть ↻</span>
            </div>
            <div class="flashcard-face flashcard-back">
              <span class="flashcard-explanation">${c.explanation}</span>
              <span class="flashcard-sign">🤟 ${c.signHint}</span>
            </div>
          </div>
        </div>
      `).join("")}
    </div>
    <p class="flashcards-note">Переверните все карточки, чтобы запомнить термины, и переходите к проверке.</p>
  `;
}

function bindFlashcardsStep(lesson) {
  const st = state.interactive;
  document.querySelectorAll(".flashcard").forEach(card => {
    const toggle = () => {
      const i = parseInt(card.dataset.card);
      st.flashFlipped[i] = !st.flashFlipped[i];
      card.classList.toggle("flipped");
    };
    card.addEventListener("click", toggle);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    });
  });
}

// ==========================================================================
// STEP 5 — MICRO-QUIZ
// ==========================================================================
function renderMicroQuizStep(lesson) {
  const q = lesson.microQuizStep;
  const st = state.interactive;

  return `
    <div class="il-step-intro">
      <h3 class="il-step-title">✅ ${q.title}</h3>
      <p class="il-step-sub">${q.subtitle}</p>
    </div>

    <div class="microquiz">
      ${q.questions.map((item, qi) => {
        const sel = st.microSelections[qi];
        const checked = st.microChecked[qi];
        return `
          <div class="microquiz-item" data-mq="${qi}">
            <div class="microquiz-question">${qi + 1}. ${item.question}</div>
            <div class="microquiz-options">
              ${item.options.map((opt, oi) => {
                let cls = "";
                if (checked) {
                  if (oi === item.correctIndex) cls = "correct";
                  else if (oi === sel) cls = "incorrect";
                } else if (oi === sel) cls = "selected";
                return `<button class="microquiz-option ${cls}" data-q="${qi}" data-o="${oi}" ${checked ? "disabled" : ""}>${opt}</button>`;
              }).join("")}
            </div>
            <div class="microquiz-explanation" style="display:${checked ? "block" : "none"}">
              ${sel === item.correctIndex ? "✅ Верно! " : "💡 "}${item.explanation}
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function bindMicroQuizStep(lesson) {
  const st = state.interactive;
  document.querySelectorAll(".microquiz-option").forEach(btn => {
    btn.addEventListener("click", () => {
      const qi = parseInt(btn.dataset.q);
      if (st.microChecked[qi]) return;
      st.microSelections[qi] = parseInt(btn.dataset.o);
      st.microChecked[qi] = true; // immediate feedback locks the question
      renderInteractiveLesson(lesson);
    });
  });
}

// ==========================================================================
// COMPLETION SCREEN
// ==========================================================================
function renderInteractiveDone(lesson) {
  const st = state.interactive;
  const correct = lesson.microQuizStep.questions.filter(
    (item, i) => st.microSelections[i] === item.correctIndex
  ).length;
  const total = lesson.microQuizStep.questions.length;

  elements.app.innerHTML = `
    <div class="container">
      <div class="il-shell il-done">
        <div class="il-done-badge">🎉</div>
        <h2>Урок «${lesson.title}» пройден!</h2>
        <p class="il-done-sub">Вы прошли все 5 шагов: жесты РЖЯ, синтаксис, реакцию, словарь и проверку.</p>
        <div class="il-done-score">Результат мини-квиза: <b>${correct} из ${total}</b></div>
        <div class="il-done-summary">
          <div class="il-done-formula">6CO₂ + 6H₂O <span>→ свет, хлорофилл →</span> C₆H₁₂O₆ + 6O₂</div>
        </div>
        <div class="il-done-actions">
          <button class="il-btn il-btn-ghost" id="il-restart">↻ Пройти заново</button>
          <button class="il-btn il-btn-primary" onclick="window.location.hash = '#/'">В библиотеку →</button>
        </div>
      </div>
    </div>
  `;

  const restart = document.getElementById("il-restart");
  if (restart) restart.addEventListener("click", () => {
    state.interactive = makeInteractiveState();
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderInteractiveLesson(lesson);
  });
}
