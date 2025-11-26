// =========================
// "База данных" в памяти
// =========================

var db = {
  epics: [],    // { id, title, stories: [storyId] }
  stories: [],  // { id, title, epicId, tasks: [taskId] }
  tasks: [],    // { id, title, assignee, status, storyId, dueTimestamp, deadlineWarned, deadlineOverdueWarned }
  members: []   // { id, name, role }
};

var nextIdValue = 1;
function nextId() {
  var id = nextIdValue;
  nextIdValue += 1;
  return id;
}

// =========================
// Утилиты для DOM и логирования
// =========================

function $(id) {
  return document.getElementById(id);
}

function logLine(text) {
  var logEl = $("log");
  if (!logEl) return;
  var time = new Date().toLocaleTimeString();
  logEl.textContent = "[" + time + "] " + text + "\n" + logEl.textContent;
}

// =========================
// АНАЛИТИКА
// =========================

function updateAnalytics() {
  var teamStatsEl = $("teamStats");
  var taskStatsEl = $("taskStats");
  if (!teamStatsEl && !taskStatsEl) return;

  // --- по команде ---
  if (teamStatsEl) {
    var countsByMember = {};
    var roleByMember = {};
    var i, m, t;

    for (i = 0; i < db.members.length; i++) {
      m = db.members[i];
      countsByMember[m.name] = 0;
      roleByMember[m.name] = m.role;
    }

    for (i = 0; i < db.tasks.length; i++) {
      t = db.tasks[i];
      if (t.assignee && countsByMember.hasOwnProperty(t.assignee)) {
        countsByMember[t.assignee] += 1;
      }
    }

    var textTeam = "";
    if (db.members.length === 0) {
      textTeam = "Команда ещё не задана.";
    } else {
      textTeam = "Нагрузка по участникам:\n";
      for (var name in countsByMember) {
        if (!countsByMember.hasOwnProperty(name)) continue;
        textTeam += "- " + name + " (" + roleByMember[name] + "): " + countsByMember[name] + " задач\n";
      }
    }
    teamStatsEl.textContent = textTeam;
  }

  // --- по задачам ---
  if (taskStatsEl) {
    var todo = 0;
    var inprogress = 0;
    var done = 0;
    var overdue = 0;
    var risk = 0;

    var now = Date.now();
    var oneDay = 24 * 60 * 60 * 1000;

    for (var j = 0; j < db.tasks.length; j++) {
      var task = db.tasks[j];
      if (task.status === "todo") todo += 1;
      else if (task.status === "inprogress") inprogress += 1;
      else if (task.status === "done") done += 1;

      if (task.dueTimestamp && task.status !== "done") {
        var diff = task.dueTimestamp - now;
        if (diff < 0) {
          overdue += 1;
        } else if (diff <= oneDay) {
          risk += 1;
        }
      }
    }

    var textTasks = "";
    textTasks += "Статусы задач:\n";
    textTasks += "- To Do: " + todo + "\n";
    textTasks += "- In Progress: " + inprogress + "\n";
    textTasks += "- Done: " + done + "\n";
    textTasks += "\nРиски по срокам:\n";
    textTasks += "- Задач с риском по дедлайну (< 24ч): " + risk + "\n";
    textTasks += "- Просроченных задач: " + overdue + "\n";

    taskStatsEl.textContent = textTasks;
  }
}

// =========================
// Рендер команды
// =========================

function renderTeam() {
  var list = $("teamList");
  if (!list) return;
  list.innerHTML = "";
  for (var i = 0; i < db.members.length; i++) {
    var m = db.members[i];
    var div = document.createElement("div");
    div.className = "team-tag";
    div.textContent = m.name + " (" + m.role + ")";
    list.appendChild(div);
  }
  updateAnalytics();
}

// =========================
// Рендер канбан-доски
// =========================

function renderBoard() {
  var todoList = $("todoList");
  var inprogressList = $("inprogressList");
  var doneList = $("doneList");
  if (!todoList || !inprogressList || !doneList) return;

  todoList.innerHTML = "";
  inprogressList.innerHTML = "";
  doneList.innerHTML = "";

  var now = Date.now();
  var oneDay = 24 * 60 * 60 * 1000;

  for (var i = 0; i < db.tasks.length; i++) {
    var t = db.tasks[i];

    var card = document.createElement("div");
    card.className = "task-card";
    card.setAttribute("draggable", "true");
    card.setAttribute("data-id", t.id);

    card.ondragstart = function (e) {
      var id = e.target.getAttribute("data-id");
      e.dataTransfer.setData("text/plain", id);
    };

    var titleEl = document.createElement("div");
    titleEl.className = "task-title";
    titleEl.textContent = t.title;

    var metaEl = document.createElement("div");
    metaEl.className = "task-meta";

    var deadlineText = "";
    if (t.dueTimestamp) {
      var d = new Date(t.dueTimestamp);
      var yyyy = d.getFullYear();
      var mm = (d.getMonth() + 1).toString();
      if (mm.length < 2) mm = "0" + mm;
      var dd = d.getDate().toString();
      if (dd.length < 2) dd = "0" + dd;
      deadlineText = " | Дедлайн: " + yyyy + "-" + mm + "-" + dd;

      var diff = t.dueTimestamp - now;
      if (diff < 0 && t.status !== "done") {
        deadlineText += " (просрочено)";
      } else if (diff <= oneDay && t.status !== "done") {
        deadlineText += " (риск по сроку)";
      }
    }

    metaEl.textContent =
      "Исполнитель: " + (t.assignee || "—") + " | Статус: " + t.status + deadlineText;

    card.appendChild(titleEl);
    card.appendChild(metaEl);

    if (t.status === "todo") {
      todoList.appendChild(card);
    } else if (t.status === "inprogress") {
      inprogressList.appendChild(card);
    } else {
      doneList.appendChild(card);
    }
  }

  updateAnalytics();
}

// =========================
// Drag & Drop для колонок
// =========================

function setupLaneDnD(laneId, statusName) {
  var lane = $(laneId);
  if (!lane) return;
  lane.ondragover = function (e) {
    e.preventDefault();
  };
  lane.ondrop = function (e) {
    e.preventDefault();
    var idStr = e.dataTransfer.getData("text/plain");
    var id = parseInt(idStr, 10);
    for (var i = 0; i < db.tasks.length; i++) {
      if (db.tasks[i].id === id) {
        db.tasks[i].status = statusName;
        logLine("Задача #" + id + " → " + statusName);
        break;
      }
    }
    renderBoard();
  };
}

setupLaneDnD("todoLane", "todo");
setupLaneDnD("inprogressLane", "inprogress");
setupLaneDnD("doneLane", "done");

// =========================
// Создание таска с дедлайном
// =========================

function createTask(title, status, storyId, dueDays) {
  var days = typeof dueDays === "number" ? dueDays : 3;
  var now = Date.now();
  var dueTs = now + days * 24 * 60 * 60 * 1000;

  var t = {
    id: nextId(),
    title: title,
    assignee: null,
    status: status || "todo",
    storyId: storyId || null,
    dueTimestamp: dueTs,
    deadlineWarned: false,
    deadlineOverdueWarned: false
  };
  db.tasks.push(t);
  logLine("Создана задача: " + title + " (дедлайн через " + days + " дн.)");
  return t;
}

// =========================
// Обработчики кнопок
// =========================

function onAddMemberClick() {
  var nameEl = $("memberName");
  var roleEl = $("memberRole");
  if (!nameEl || !roleEl) return;
  var name = nameEl.value.trim();
  var role = roleEl.value;

  if (!name) {
    alert("Введите имя участника");
    return;
  }

  db.members.push({
    id: nextId(),
    name: name,
    role: role
  });

  nameEl.value = "";
  renderTeam();
  logLine("Добавлен участник: " + name + " (" + role + ")");
}

function onCreateEpicClick() {
  var tzEl = $("tzInput");
  if (!tzEl) return;
  var text = tzEl.value;
  if (!text || !text.trim()) {
    alert("Вставь ТЗ в поле");
    return;
  }

  createEpicFromText(text);
  renderBoard();

  // AI-задаёт уточняющие вопросы
  var ltext = text.toLowerCase();
  if (ltext.indexOf("дедлайн") === -1 &&
      ltext.indexOf("deadline") === -1 &&
      ltext.indexOf("срок") === -1) {
    logLine("AI: Уточните, пожалуйста, дедлайны для этого эпика.");
  }
  if (ltext.indexOf("зависимости") === -1 &&
      ltext.indexOf("dependency") === -1 &&
      ltext.indexOf("интеграция") === -1) {
    logLine("AI: Есть ли внешние зависимости (другие команды, API, поставщики)?");
  }
}

function onAutoAssignClick() {
  autoAssignAll();
  renderBoard();
}

function onExportClick() {
  var dataStr = JSON.stringify(db, null, 2);
  var blob = new Blob([dataStr], { type: "application/json" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "ai-scrum-data.json";
  a.click();
  URL.revokeObjectURL(url);
  logLine("Экспортировано состояние в JSON (имитация выгрузки в Jira).");
}

// Кнопка "Создать всё"
function onCreateAllClick() {
  var tzEl = $("tzInput");
  if (!tzEl) return;
  var text = tzEl.value;
  if (!text || !text.trim()) {
    alert("Сначала вставьте ТЗ");
    return;
  }
  createEpicFromText(text);
  autoAssignAll();
  renderBoard();
  logLine("AI: полный цикл по ТЗ выполнен (эпик → stories → задачи → назначение).");
}

// =========================
// Логика создания эпика + декомпозиции
// =========================

function createEpicFromText(text) {
  var firstLine = text.split(/\r?\n/)[0];
  if (!firstLine) {
    firstLine = text;
  }
  firstLine = firstLine.trim();
  if (firstLine.length > 80) {
    firstLine = firstLine.slice(0, 80);
  }

  var epic = {
    id: nextId(),
    title: firstLine,
    stories: []
  };
  db.epics.push(epic);
  logLine("Создан эпик: " + epic.title);

  var lines = text.split(/\r?\n/);
  var storiesText = [];
  var i, l;

  for (i = 0; i < lines.length; i++) {
    l = lines[i].trim();
    if (!l) continue;
    if (l.indexOf("- ") === 0 || l.indexOf("* ") === 0) {
      storiesText.push(l.slice(2));
    } else if (/^(as a|as an|как пользователь|как админ)/i.test(l)) {
      storiesText.push(l);
    }
  }

  if (storiesText.length === 0) {
    var sent = text.split(/[.!?]/);
    for (var j = 0; j < sent.length && j < 4; j++) {
      var s = sent[j].trim();
      if (s) storiesText.push(s);
    }
  }

  for (var k = 0; k < storiesText.length; k++) {
    var stTitle = storiesText[k];
    if (stTitle.length > 120) {
      stTitle = stTitle.slice(0, 120);
    }
    var story = {
      id: nextId(),
      title: stTitle,
      epicId: epic.id,
      tasks: []
    };
    db.stories.push(story);
    epic.stories.push(story.id);
    logLine("User story: " + story.title);

    var lower = stTitle.toLowerCase();
    var needFrontend = /ui|frontend|страниц|интерфейс|верстк/i.test(lower);
    var needBackend = /api|backend|сервер|бэкенд|логик/i.test(lower);
    var needDb = /db|database|бд|sql|хранени/i.test(lower);

    if (needFrontend) {
      var t1 = createTask(story.title + " — Frontend", "todo", story.id, 5);
      story.tasks.push(t1.id);
    }
    if (needBackend) {
      var t2 = createTask(story.title + " — Backend", "todo", story.id, 5);
      story.tasks.push(t2.id);
    }
    if (needDb) {
      var t3 = createTask(story.title + " — Database", "todo", story.id, 6);
      story.tasks.push(t3.id);
    }

    var t4 = createTask(story.title + " — Integration", "todo", story.id, 7);
    var t5 = createTask(story.title + " — QA / Тестирование", "todo", story.id, 8);
    story.tasks.push(t4.id);
    story.tasks.push(t5.id);
  }

  logLine("AI: декомпозиция завершена. Рекомендация — уточнить приоритеты stories и риски по критичным задачам.");
}

// =========================
// Авто-назначение задач по участникам
// =========================

function autoAssignAll() {
  if (db.members.length === 0) {
    logLine("Нет участников команды для назначения задач.");
    return;
  }

  var counts = {};
  var i, j, t, m, k, task, best, n;

  for (i = 0; i < db.members.length; i++) {
    counts[db.members[i].id] = 0;
  }

  for (j = 0; j < db.tasks.length; j++) {
    t = db.tasks[j];
    if (t.assignee) {
      for (m = 0; m < db.members.length; m++) {
        if (db.members[m].name === t.assignee) {
          counts[db.members[m].id] += 1;
        }
      }
    }
  }

  for (k = 0; k < db.tasks.length; k++) {
    task = db.tasks[k];
    if (task.assignee) continue;

    best = db.members[0];
    for (n = 1; n < db.members.length; n++) {
      var mbr = db.members[n];
      if (counts[mbr.id] < counts[best.id]) {
        best = mbr;
      }
    }
    task.assignee = best.name;
    counts[best.id] += 1;
    logLine("AI: задача «" + task.title + "» назначена на " + best.name);
  }

  updateAnalytics();
}

// =========================
// Стендап: парсинг текста
// =========================

function parseStandupText(text) {
  var lines = text.split(/\r?\n/);
  var res = {
    yesterday: [],
    today: [],
    blockers: []
  };

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;
    var l = line.toLowerCase();

    if (l.indexOf("вчера") !== -1 || l.indexOf("yesterday") !== -1) {
      res.yesterday.push(line);
    } else if (l.indexOf("сегодня") !== -1 || l.indexOf("today") !== -1) {
      res.today.push(line);
    } else if (l.indexOf("блок") !== -1 || l.indexOf("problem") !== -1 || l.indexOf("blocker") !== -1) {
      res.blockers.push(line);
    }
  }

  return res;
}

function onParseStandupClick() {
  var inp = $("standupInput");
  var out = $("standupResult");
  if (!inp || !out) return;

  var text = inp.value;
  if (!text || !text.trim()) {
    out.textContent = "Введите текст стендапа";
    return;
  }

  var res = parseStandupText(text);
  var s = "";
  s += "Вчера:\n" + (res.yesterday.length ? res.yesterday.join("\n") : "-") + "\n\n";
  s += "Сегодня:\n" + (res.today.length ? res.today.join("\n") : "-") + "\n\n";
  s += "Блокеры:\n" + (res.blockers.length ? res.blockers.join("\n") : "-");
  out.textContent = s;

  logLine("AI: стендап разобран. Выделены прошлые задачи, планы и блокеры.");
}

// Создание задач из стендапа
function onCreateTasksFromStandupClick() {
  var inp = $("standupInput");
  if (!inp) return;
  var text = inp.value;
  if (!text || !text.trim()) {
    alert("Сначала вставьте текст стендапа");
    return;
  }

  var res = parseStandupText(text);
  var all = res.today.concat(res.blockers);
  if (all.length === 0) {
    all = res.yesterday;
  }
  if (all.length === 0) {
    logLine("AI: не нашла action items в стендапе.");
    return;
  }

  for (var i = 0; i < all.length; i++) {
    var line = all[i];
    var t = createTask("Action: " + line, "todo", null, 1); // action → дедлайн через 1 день
    var nameMatch = line.match(/([А-ЯA-Z][а-яa-z]+)\s*[:,-]/);
    if (nameMatch) {
      t.assignee = nameMatch[1];
      logLine("AI: задача «" + t.title + "» назначена на " + t.assignee + " (из текста стендапа)");
    }
  }

  renderBoard();
  logLine("AI: задачи из стендапа добавлены в Kanban-доску.");
}

// =========================
// Имитация подключения к звонку (Speech Recognition)
// =========================

var recognition = null;

if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new Rec();
  recognition.lang = "ru-RU";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = function () {
    var st = $("recStatus");
    if (st) st.textContent = "Идёт запись речи...";
    logLine("AI: подключился к «звонку» и слушает речь.");
  };

  recognition.onresult = function (event) {
    var text = "";
    for (var i = 0; i < event.results.length; i++) {
      text += event.results[i][0].transcript + " ";
    }
    var inp = $("standupInput");
    if (inp) {
      inp.value = (inp.value ? inp.value + "\n" : "") + text.trim();
    }
    logLine("AI: получена транскрибация речи: " + text.trim());
  };

  recognition.onerror = function (e) {
    logLine("Speech error: " + e.error);
  };

  recognition.onend = function () {
    var st = $("recStatus");
    if (st) st.textContent = "Речь не записывается";
    var startBtn = $("startRecBtn");
    var stopBtn = $("stopRecBtn");
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = true;
    logLine("AI: отключился от «звонка».");
  };
} else {
  logLine("Браузер не поддерживает Web Speech API. Запись голоса недоступна.");
}

function onStartRecClick() {
  if (!recognition) {
    alert("Распознавание речи не поддерживается этим браузером. Попробуйте Chrome/Edge.");
    return;
  }
  var startBtn = $("startRecBtn");
  var stopBtn = $("stopRecBtn");
  if (startBtn) startBtn.disabled = true;
  if (stopBtn) stopBtn.disabled = false;
  recognition.start();
}

function onStopRecClick() {
  if (recognition) {
    recognition.stop();
  }
}

// =========================
// УВЕДОМЛЕНИЯ О ДЕДЛАЙНАХ
// =========================

var notificationsInitialized = false;

function initNotifications() {
  if (notificationsInitialized) return;
  notificationsInitialized = true;

  if (!("Notification" in window)) {
    logLine("Браузер не поддерживает Notification API.");
    return;
  }

  if (Notification.permission === "default") {
    Notification.requestPermission(function (perm) {
      if (perm === "granted") {
        logLine("Уведомления включены: AI сможет напоминать о дедлайнах.");
      } else {
        logLine("Пользователь отклонил уведомления. Напоминания будут только в логе.");
      }
    });
  }
}

function pushNotification(title, body) {
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, { body: body });
  } catch (e) {
    // игнорируем ошибки
  }
}

function checkDeadlines() {
  var now = Date.now();
  var oneDay = 24 * 60 * 60 * 1000;

  for (var i = 0; i < db.tasks.length; i++) {
    var t = db.tasks[i];
    if (!t.dueTimestamp || t.status === "done") continue;

    var diff = t.dueTimestamp - now;

    if (diff < 0 && !t.deadlineOverdueWarned) {
      t.deadlineOverdueWarned = true;
      logLine("AI: задача просрочена — «" + t.title + "». Рекомендую поднять приоритет или перенести срок.");
      pushNotification("Просроченная задача", t.title);
    } else if (diff <= oneDay && diff >= 0 && !t.deadlineWarned) {
      t.deadlineWarned = true;
      logLine("AI: менее 24 часов до дедлайна задачи «" + t.title + "». Проверьте, успевает ли исполнитель.");
      pushNotification("Скоро дедлайн", t.title);
    }
  }
}

// =========================
// Инициализация
// =========================

renderTeam();
renderBoard();
logLine("AI Scrum Master готов. Вставь ТЗ и нажми «Создать эпик и декомпозицию» или «Создать всё».");

// запускаем проверку дедлайнов раз в минуту
initNotifications();
setInterval(checkDeadlines, 60000);