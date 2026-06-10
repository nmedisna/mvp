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
  isChatTyping: false
};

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

  if (hash === "#/" || hash === "") {
    state.currentLessonId = null;
    renderLibraryPage();
  } else if (hash.startsWith("#/lesson/")) {
    const lessonId = hash.replace("#/lesson/", "");
    const lesson = LESSONS_DATA.find(l => l.id === lessonId);
    
    if (lesson) {
      state.currentLessonId = lessonId;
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
  document.title = "Библиотека уроков по физике 8 класс | HearU";
  
  // Get all unique categories for filter tabs
  const categories = ["Все", ...new Set(LESSONS_DATA.map(l => l.category))];
  
  elements.app.innerHTML = `
    <div class="container">
      <section class="search-section">
        <h1 class="search-title">Физика, 8 класс</h1>
        <p class="search-subtitle">Библиотека адаптированных уроков для глухих и слабослышащих учеников</p>
        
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
