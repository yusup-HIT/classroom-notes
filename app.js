"use strict";

const DB_NAME = "class-notes-db";
const DB_VERSION = 1;
const MAX_FILE_SIZE = 100 * 1024 * 1024;

const NOTE_TYPES = {
  class: {
    label: "课堂笔记",
    shortLabel: "课堂",
    contentLabel: "课堂内容",
    titlePlaceholder: "例如：高数 · 极限的定义",
    contentPlaceholder: "板书重点、老师的话、需要复习的内容……",
  },
  quote: {
    label: "老师金句",
    shortLabel: "金句",
    contentLabel: "原话",
    titlePlaceholder: "例如：老师今天说的一句话",
    contentPlaceholder: "把老师的重要原话记在这里……",
  },
  file: {
    label: "重点文件",
    shortLabel: "文件",
    contentLabel: "资料说明",
    titlePlaceholder: "例如：第三章复习讲义",
    contentPlaceholder: "这份文件为什么重要，课上还提到了什么……",
  },
  homework: {
    label: "作业",
    shortLabel: "作业",
    contentLabel: "作业要求",
    titlePlaceholder: "例如：完成第三章课后习题",
    contentPlaceholder: "题目范围、提交要求、容易遗漏的地方……",
  },
};

const ICONS = {
  class:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 1 5 16V4.5Z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
  quote:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h6v6H7v2c0 2-1 3-2 4M15 6h4v6h-2v2c0 2 1 3 2 4"/></svg>',
  file:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h5"/><path d="M9 13h6M9 17h5"/></svg>',
  homework:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17H6zM9 7h6M9 11h6M9 15h3"/><path d="m15 17 1.5 1.5L19 16"/></svg>',
  image:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 4.5-4.5 3 3 2-2L19 17"/></svg>',
  audio:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3M9 20h6"/></svg>',
  attachment:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h5"/></svg>',
  micro:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3M9 20h6"/></svg>',
  remove:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  pin:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6-5.4 6-11a6 6 0 1 0-12 0c0 5.6 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/></svg>',
};

const state = {
  notes: [],
  filter: "all",
  search: "",
  editId: null,
  detailId: null,
  draftAttachments: [],
  detailObjectUrls: [],
  recorder: null,
  saving: false,
};

let database = null;
let toastTimer = null;
let deferredInstallPrompt = null;

const elements = {};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  cacheElements();
  bindEvents();
  setTodayLabel();

  try {
    database = await openDatabase();
    await refreshNotes();
  } catch (error) {
    console.error(error);
    showToast("无法打开本地数据，请检查浏览器是否允许网站存储", true);
    renderNotes();
  }

  registerServiceWorker();
  setupInstallPrompt();
}

function cacheElements() {
  const ids = [
    "todayLabel",
    "noteCount",
    "attachmentCount",
    "searchInput",
    "notesGrid",
    "emptyState",
    "emptyTitle",
    "emptyText",
    "emptyCreateButton",
    "newNoteButton",
    "mobileNewButton",
    "dataButton",
    "dataMenu",
    "installButton",
    "editorDialog",
    "noteForm",
    "editorEyebrow",
    "editorTitle",
    "titleInput",
    "courseInput",
    "courseSuggestions",
    "dueDateField",
    "dueDateInput",
    "contentLabel",
    "contentInput",
    "recordButton",
    "recordButtonLabel",
    "recordingTimer",
    "photoButton",
    "fileButton",
    "photoInput",
    "fileInput",
    "attachmentList",
    "detailDialog",
    "detailBody",
    "detailType",
    "detailMeta",
    "detailTitle",
    "detailContent",
    "detailAttachments",
    "deleteNoteButton",
    "editNoteButton",
    "toast",
    "toastText",
    "importInput",
  ];

  ids.forEach((id) => {
    elements[id] = document.getElementById(id);
  });
}

function bindEvents() {
  document.querySelectorAll("[data-create-type]").forEach((button) => {
    button.addEventListener("click", () => openEditor(null, button.dataset.createType));
  });

  [elements.newNoteButton, elements.mobileNewButton, elements.emptyCreateButton].forEach((button) => {
    button.addEventListener("click", () => openEditor());
  });

  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => closeDialog(document.getElementById(button.dataset.closeDialog)));
  });

  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach((tab) => {
        const active = tab === button;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      renderNotes();
    });
  });

  elements.searchInput.addEventListener("input", (event) => {
    state.search = event.target.value.trim();
    renderNotes();
  });

  elements.noteForm.addEventListener("submit", saveEditor);
  document.querySelectorAll('input[name="noteType"]').forEach((input) => {
    input.addEventListener("change", () => updateEditorType(input.value));
  });

  elements.titleInput.addEventListener("input", () => {
    elements.titleInput.classList.remove("invalid");
  });

  elements.recordButton.addEventListener("click", toggleRecording);
  elements.photoButton.addEventListener("click", () => elements.photoInput.click());
  elements.fileButton.addEventListener("click", () => elements.fileInput.click());
  elements.photoInput.addEventListener("change", handleAttachmentInput);
  elements.fileInput.addEventListener("change", handleAttachmentInput);

  elements.detailDialog.addEventListener("close", cleanupDetail);
  elements.editorDialog.addEventListener("close", cleanupEditor);

  elements.deleteNoteButton.addEventListener("click", deleteCurrentNote);
  elements.editNoteButton.addEventListener("click", () => {
    const note = findNote(state.detailId);
    if (!note) return;
    const id = note.id;
    closeDialog(elements.detailDialog);
    openEditor(note, note.type, id);
  });

  elements.dataButton.addEventListener("click", (event) => {
    event.stopPropagation();
    const willOpen = elements.dataMenu.hidden;
    elements.dataMenu.hidden = !willOpen;
    elements.dataButton.setAttribute("aria-expanded", String(willOpen));
  });

  elements.dataMenu.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    closeDataMenu();
    if (actionButton.dataset.action === "export") exportBackup();
    if (actionButton.dataset.action === "import") elements.importInput.click();
  });

  elements.importInput.addEventListener("change", importBackup);
  elements.installButton.addEventListener("click", installApp);

  document.addEventListener("click", (event) => {
    if (!event.target.closest("#dataMenu") && !event.target.closest("#dataButton")) {
      closeDataMenu();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "/" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "")
    ) {
      event.preventDefault();
      elements.searchInput.focus();
    }
    if (event.key === "Escape") closeDataMenu();
  });

  [elements.editorDialog, elements.detailDialog].forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    elements.installButton.hidden = true;
    showToast("课堂便签已安装到桌面");
  });
}

function setTodayLabel() {
  const now = new Date();
  const weekday = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][now.getDay()];
  elements.todayLabel.textContent = `${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${weekday}`;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is not supported"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("notes")) {
        const notesStore = db.createObjectStore("notes", { keyPath: "id" });
        notesStore.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains("attachments")) {
        const attachmentsStore = db.createObjectStore("attachments", { keyPath: "id" });
        attachmentsStore.createIndex("noteId", "noteId");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function dbRequest(storeName, mode, operation) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = operation(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAttachmentsForNote(noteId) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("attachments", "readonly");
    const index = transaction.objectStore("attachments").index("noteId");
    const request = index.getAll(noteId);
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

async function refreshNotes() {
  const notes = await dbRequest("notes", "readonly", (store) => store.getAll());
  state.notes = notes.sort((a, b) => b.updatedAt - a.updatedAt);
  updateCounts();
  updateCourseSuggestions();
  renderNotes();
}

function updateCounts() {
  const attachmentTotal = state.notes.reduce((total, note) => total + (note.attachments?.length || 0), 0);
  elements.noteCount.textContent = String(state.notes.length);
  elements.attachmentCount.textContent = String(attachmentTotal);
}

function updateCourseSuggestions() {
  const courses = [...new Set(state.notes.map((note) => note.course?.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "zh-CN")
  );
  elements.courseSuggestions.replaceChildren(
    ...courses.map((course) => {
      const option = document.createElement("option");
      option.value = course;
      return option;
    })
  );
}

function renderNotes() {
  const query = state.search.toLocaleLowerCase("zh-CN");
  const filtered = state.notes.filter((note) => {
    const matchesFilter = state.filter === "all" || note.type === state.filter;
    if (!matchesFilter) return false;
    if (!query) return true;
    const attachmentNames = (note.attachments || []).map((attachment) => attachment.name).join(" ");
    const searchable = `${note.title || ""} ${note.course || ""} ${note.content || ""} ${attachmentNames}`.toLocaleLowerCase(
      "zh-CN"
    );
    return searchable.includes(query);
  });

  elements.notesGrid.replaceChildren(...filtered.map(createNoteCard));
  const isEmpty = filtered.length === 0;
  elements.emptyState.hidden = !isEmpty;
  elements.notesGrid.hidden = isEmpty;

  if (isEmpty) {
    const hasFilters = state.filter !== "all" || state.search;
    elements.emptyTitle.textContent = hasFilters ? "没有找到相关记录" : "还没有课堂记录";
    elements.emptyText.textContent = hasFilters
      ? "换个关键词或筛选类型试试。"
      : "从一张照片、一段录音或一句话开始吧。";
    elements.emptyCreateButton.hidden = Boolean(hasFilters);
  }
}

function createNoteCard(note) {
  const type = NOTE_TYPES[note.type] || NOTE_TYPES.class;
  const card = document.createElement("button");
  card.type = "button";
  card.className = "note-card";
  card.dataset.type = note.type;
  card.addEventListener("click", () => openDetail(note.id));

  const top = document.createElement("div");
  top.className = "note-card-top";

  const badge = document.createElement("span");
  badge.className = `note-type-badge ${note.type}`;
  badge.textContent = type.shortLabel;

  const date = document.createElement("time");
  date.className = "note-date";
  date.dateTime = new Date(note.updatedAt).toISOString();
  date.textContent = formatRelativeDate(note.updatedAt);
  top.append(badge, date);

  const title = document.createElement("h3");
  title.textContent = note.title || "未命名便签";

  const course = document.createElement("p");
  course.className = "note-course";
  const pin = document.createElement("span");
  pin.innerHTML = ICONS.pin;
  pin.setAttribute("aria-hidden", "true");
  pin.style.display = "contents";
  const courseText = document.createElement("span");
  courseText.textContent = note.course || "未填写课程";
  course.append(pin, courseText);

  const excerpt = document.createElement("p");
  excerpt.className = "note-excerpt";
  excerpt.textContent =
    note.content?.trim() ||
    (note.attachments?.length ? "这条记录包含附件，点开查看。" : `这是一条${type.label}。`);

  const footer = document.createElement("div");
  footer.className = "note-card-footer";
  const summary = document.createElement("div");
  summary.className = "attachment-summary";

  const attachments = note.attachments || [];
  const audioCount = attachments.filter((item) => item.kind === "audio").length;
  const imageCount = attachments.filter((item) => item.kind === "image").length;
  const fileCount = attachments.length - audioCount - imageCount;

  if (audioCount) summary.append(createAttachmentSummary(ICONS.micro, `${audioCount} 段录音`));
  if (imageCount) summary.append(createAttachmentSummary(ICONS.image, `${imageCount} 张图片`));
  if (fileCount) summary.append(createAttachmentSummary(ICONS.attachment, `${fileCount} 个文件`));

  footer.append(summary);
  if (note.type === "homework" && note.dueDate) {
    const due = document.createElement("span");
    due.className = "due-chip";
    due.textContent = formatDueDate(note.dueDate);
    footer.append(due);
  }

  card.append(top, title, course, excerpt, footer);
  return card;
}

function createAttachmentSummary(icon, label) {
  const summary = document.createElement("span");
  summary.innerHTML = icon;
  const text = document.createElement("span");
  text.textContent = label;
  summary.append(text);
  return summary;
}

function formatRelativeDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDifference = Math.round((startToday - startDate) / 86400000);
  const time = date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });

  if (dayDifference === 0) return `今天 ${time}`;
  if (dayDifference === 1) return "昨天";
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
}

function formatFullDate(timestamp) {
  return new Date(timestamp).toLocaleString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDueDate(value) {
  const due = parseLocalDate(value);
  if (!due) return "已设置截止日期";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.ceil((due.getTime() - startToday.getTime()) / 86400000);
  if (days < 0) return "已过期";
  if (days === 0) return "今天截止";
  if (days === 1) return "明天截止";
  return `${due.getMonth() + 1}/${due.getDate()} 截止`;
}

function parseLocalDate(value) {
  if (!value) return null;
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

async function openEditor(note = null, requestedType = "class", knownId = null) {
  if (elements.editorDialog.open) return;
  state.editId = knownId || note?.id || null;
  state.draftAttachments.forEach(revokeDraftUrl);
  state.draftAttachments = [];

  let type = requestedType || note?.type || "class";
  if (note?.id && database) {
    try {
      const attachments = await getAttachmentsForNote(note.id);
      state.draftAttachments = attachments.map((attachment) => ({
        ...attachment,
        url: URL.createObjectURL(attachment.blob),
      }));
    } catch (error) {
      console.error(error);
      showToast("读取附件失败，可以继续编辑文字", true);
    }
  }

  elements.noteForm.reset();
  elements.editorEyebrow.textContent = note ? "编辑便签" : "新便签";
  elements.editorTitle.textContent = note ? "继续整理这段记录" : "记录课堂";
  elements.titleInput.value = note?.title || "";
  elements.courseInput.value = note?.course || "";
  elements.contentInput.value = note?.content || "";
  elements.dueDateInput.value = note?.dueDate || "";
  elements.titleInput.classList.remove("invalid");

  const typeInput = elements.noteForm.querySelector(`input[name="noteType"][value="${type}"]`);
  if (typeInput) typeInput.checked = true;
  updateEditorType(type);
  renderDraftAttachments();
  elements.editorDialog.showModal();

  if (window.innerWidth > 720) {
    window.setTimeout(() => elements.titleInput.focus(), 80);
  }
}

function updateEditorType(type) {
  const config = NOTE_TYPES[type] || NOTE_TYPES.class;
  elements.dueDateField.hidden = type !== "homework";
  elements.contentLabel.textContent = config.contentLabel;
  elements.titleInput.placeholder = config.titlePlaceholder;
  elements.contentInput.placeholder = config.contentPlaceholder;
}

function closeDialog(dialog) {
  if (!dialog?.open) return;
  dialog.close();
}

function cleanupEditor() {
  stopRecording(true);
  state.draftAttachments.forEach(revokeDraftUrl);
  state.draftAttachments = [];
  state.editId = null;
  state.saving = false;
  elements.noteForm.querySelector('button[type="submit"]').disabled = false;
}

function revokeDraftUrl(attachment) {
  if (attachment.url) URL.revokeObjectURL(attachment.url);
}

async function saveEditor(event) {
  event.preventDefault();
  if (state.saving) return;

  const title = elements.titleInput.value.trim();
  if (!title) {
    elements.titleInput.classList.add("invalid");
    elements.titleInput.focus();
    showToast("请先给这条便签写个标题", true);
    return;
  }

  const type = elements.noteForm.querySelector('input[name="noteType"]:checked')?.value || "class";
  const now = Date.now();
  const existing = findNote(state.editId);
  const oldAttachmentIds = new Set((existing?.attachments || []).map((attachment) => attachment.id));
  const attachmentMetadata = state.draftAttachments.map(({ blob, url, ...metadata }) => metadata);
  const currentAttachmentIds = new Set(attachmentMetadata.map((attachment) => attachment.id));

  const note = {
    id: state.editId || createId(),
    type,
    title,
    course: elements.courseInput.value.trim(),
    content: elements.contentInput.value.trim(),
    dueDate: type === "homework" ? elements.dueDateInput.value : "",
    attachments: attachmentMetadata,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  state.saving = true;
  const submitButton = elements.noteForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;

  try {
    await saveNoteWithAttachments(note, state.draftAttachments, oldAttachmentIds, currentAttachmentIds);
    await refreshNotes();
    closeDialog(elements.editorDialog);
    showToast(existing ? "便签已更新" : "已保存到课堂便签");
  } catch (error) {
    console.error(error);
    state.saving = false;
    submitButton.disabled = false;
    showToast("保存失败，请确认设备存储空间充足", true);
  }
}

function saveNoteWithAttachments(note, attachments, oldAttachmentIds, currentAttachmentIds) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(["notes", "attachments"], "readwrite");
    const notesStore = transaction.objectStore("notes");
    const attachmentsStore = transaction.objectStore("attachments");
    notesStore.put(note);

    attachments.forEach((attachment) => {
      attachmentsStore.put({
        id: attachment.id,
        noteId: note.id,
        name: attachment.name,
        mime: attachment.mime,
        size: attachment.size,
        kind: attachment.kind,
        duration: attachment.duration || null,
        createdAt: attachment.createdAt || Date.now(),
        blob: attachment.blob,
      });
    });

    oldAttachmentIds.forEach((id) => {
      if (!currentAttachmentIds.has(id)) attachmentsStore.delete(id);
    });

    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Transaction aborted"));
  });
}

function findNote(id) {
  return state.notes.find((note) => note.id === id);
}

async function openDetail(noteId) {
  const note = findNote(noteId);
  if (!note || !database || elements.detailDialog.open) return;

  cleanupDetail();
  state.detailId = note.id;
  const type = NOTE_TYPES[note.type] || NOTE_TYPES.class;
  elements.detailType.className = `note-type-badge ${note.type}`;
  elements.detailType.textContent = type.label;
  elements.detailMeta.textContent = `${note.course || "未填写课程"} · ${formatFullDate(note.updatedAt)}${
    note.dueDate ? ` · ${formatDueDate(note.dueDate)}` : ""
  }`;
  elements.detailTitle.textContent = note.title;
  elements.detailContent.textContent = note.content || "";
  elements.detailBody.className = `detail-body ${note.type === "quote" ? "detail-type-quote" : ""}`;
  elements.detailAttachments.replaceChildren();
  elements.detailDialog.showModal();

  try {
    const attachments = await getAttachmentsForNote(note.id);
    if (state.detailId !== note.id) return;
    elements.detailAttachments.append(...attachments.map(createDetailAttachment));
  } catch (error) {
    console.error(error);
    showToast("附件读取失败", true);
  }
}

function createDetailAttachment(attachment) {
  const url = URL.createObjectURL(attachment.blob);
  state.detailObjectUrls.push(url);

  if (attachment.kind === "image") {
    const figure = document.createElement("figure");
    figure.className = "detail-image";
    const image = document.createElement("img");
    image.src = url;
    image.alt = attachment.name;
    image.loading = "lazy";
    const caption = document.createElement("figcaption");
    caption.textContent = `${attachment.name} · ${formatFileSize(attachment.size)}`;
    figure.append(image, caption);
    return figure;
  }

  if (attachment.kind === "audio") {
    const wrapper = document.createElement("div");
    wrapper.className = "detail-audio";
    const label = document.createElement("p");
    label.textContent = `${attachment.name}${attachment.duration ? ` · ${formatDuration(attachment.duration)}` : ""}`;
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";
    audio.src = url;
    wrapper.append(label, audio);
    return wrapper;
  }

  const row = document.createElement("div");
  row.className = "detail-file";
  const icon = document.createElement("span");
  icon.className = "detail-file-icon";
  icon.innerHTML = ICONS.attachment;
  icon.setAttribute("aria-hidden", "true");
  const info = document.createElement("span");
  info.className = "detail-file-info";
  const name = document.createElement("strong");
  name.textContent = attachment.name;
  const size = document.createElement("small");
  size.textContent = formatFileSize(attachment.size);
  info.append(name, size);
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.name;
  link.textContent = attachment.mime === "application/pdf" ? "打开" : "下载";
  row.append(icon, info, link);
  return row;
}

function cleanupDetail() {
  state.detailObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  state.detailObjectUrls = [];
  state.detailId = null;
}

async function deleteCurrentNote() {
  const note = findNote(state.detailId);
  if (!note) return;
  if (!window.confirm(`确定删除“${note.title}”吗？录音和附件也会一起删除。`)) return;

  try {
    await deleteNote(note.id);
    await refreshNotes();
    closeDialog(elements.detailDialog);
    showToast("便签已删除");
  } catch (error) {
    console.error(error);
    showToast("删除失败，请稍后重试", true);
  }
}

function deleteNote(noteId) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(["notes", "attachments"], "readwrite");
    transaction.objectStore("notes").delete(noteId);
    const index = transaction.objectStore("attachments").index("noteId");
    const cursorRequest = index.openCursor(noteId);
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function handleAttachmentInput(event) {
  const files = [...(event.target.files || [])];
  event.target.value = "";
  if (!files.length) return;

  let skippedLargeFile = false;
  files.forEach((file) => {
    if (file.size > MAX_FILE_SIZE) {
      skippedLargeFile = true;
      return;
    }
    let kind = "file";
    if (file.type.startsWith("image/")) kind = "image";
    if (file.type.startsWith("audio/")) kind = "audio";
    state.draftAttachments.push({
      id: createId(),
      name: file.name || `附件-${Date.now()}`,
      mime: file.type || "application/octet-stream",
      size: file.size,
      kind,
      duration: null,
      createdAt: Date.now(),
      blob: file,
      url: URL.createObjectURL(file),
    });
  });
  renderDraftAttachments();
  if (skippedLargeFile) showToast("已跳过超过 100MB 的文件", true);
}

function renderDraftAttachments() {
  const items = state.draftAttachments.map((attachment) => {
    const row = document.createElement("div");
    row.className = "attachment-item";

    const preview = document.createElement("span");
    preview.className = "attachment-preview";
    if (attachment.kind === "image") {
      const image = document.createElement("img");
      image.src = attachment.url;
      image.alt = "";
      preview.append(image);
    } else {
      preview.innerHTML = attachment.kind === "audio" ? ICONS.micro : ICONS.attachment;
      preview.setAttribute("aria-hidden", "true");
    }

    const info = document.createElement("span");
    info.className = "attachment-info";
    const name = document.createElement("strong");
    name.textContent = attachment.name;
    const meta = document.createElement("small");
    const kindLabel = attachment.kind === "audio" ? "录音" : attachment.kind === "image" ? "图片" : "文件";
    const duration = attachment.duration ? ` · ${formatDuration(attachment.duration)}` : "";
    meta.textContent = `${kindLabel} · ${formatFileSize(attachment.size)}${duration}`;
    info.append(name, meta);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "attachment-remove";
    removeButton.setAttribute("aria-label", `移除 ${attachment.name}`);
    removeButton.innerHTML = ICONS.remove;
    removeButton.addEventListener("click", () => {
      revokeDraftUrl(attachment);
      state.draftAttachments = state.draftAttachments.filter((item) => item.id !== attachment.id);
      renderDraftAttachments();
    });

    row.append(preview, info, removeButton);
    return row;
  });
  elements.attachmentList.replaceChildren(...items);
}

async function toggleRecording() {
  if (state.recorder) {
    stopRecording(false);
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showToast("当前浏览器不支持录音，请使用最新版 Chrome、Edge 或 Safari", true);
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || "";
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const context = {
      recorder,
      stream,
      chunks: [],
      startedAt: Date.now(),
      timer: null,
      discard: false,
      mimeType: recorder.mimeType || mimeType || "audio/webm",
    };
    state.recorder = context;

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) context.chunks.push(event.data);
    });

    recorder.addEventListener("stop", () => finishRecording(context), { once: true });
    recorder.start(1000);
    elements.recordButton.classList.add("recording");
    elements.recordButtonLabel.textContent = "结束录音";
    elements.recordingTimer.hidden = false;
    updateRecordingTimer(context);
    context.timer = window.setInterval(() => updateRecordingTimer(context), 500);
  } catch (error) {
    console.error(error);
    let message = "无法开始录音，请检查麦克风权限";
    if (error.name === "NotAllowedError") message = "麦克风权限未开启，请在浏览器设置中允许访问";
    if (error.name === "NotFoundError") message = "没有找到可用的麦克风";
    showToast(message, true);
  }
}

function updateRecordingTimer(context) {
  const seconds = Math.floor((Date.now() - context.startedAt) / 1000);
  elements.recordingTimer.querySelector("span").textContent = formatDuration(seconds);
}

function stopRecording(discard) {
  const context = state.recorder;
  if (!context) return;
  context.discard = discard;
  window.clearInterval(context.timer);
  context.stream.getTracks().forEach((track) => track.stop());
  if (context.recorder.state !== "inactive") {
    context.recorder.stop();
  } else {
    finishRecording(context);
  }
  elements.recordButton.classList.remove("recording");
  elements.recordButtonLabel.textContent = "开始录音";
  elements.recordingTimer.hidden = true;
}

function finishRecording(context) {
  window.clearInterval(context.timer);
  context.stream.getTracks().forEach((track) => track.stop());
  if (state.recorder === context) state.recorder = null;
  elements.recordButton.classList.remove("recording");
  elements.recordButtonLabel.textContent = "开始录音";
  elements.recordingTimer.hidden = true;

  if (context.discard || !context.chunks.length) return;

  const blob = new Blob(context.chunks, { type: context.mimeType });
  const extension = getAudioExtension(context.mimeType);
  const now = new Date();
  const name = `课堂录音 ${now.getHours().toString().padStart(2, "0")}-${now
    .getMinutes()
    .toString()
    .padStart(2, "0")}.${extension}`;
  const duration = Math.max(1, Math.round((Date.now() - context.startedAt) / 1000));
  state.draftAttachments.push({
    id: createId(),
    name,
    mime: blob.type,
    size: blob.size,
    kind: "audio",
    duration,
    createdAt: Date.now(),
    blob,
    url: URL.createObjectURL(blob),
  });
  renderDraftAttachments();
  showToast("录音已添加，保存便签后会一起保留");
}

function getAudioExtension(mimeType) {
  if (mimeType.includes("mp4")) return "m4a";
  if (mimeType.includes("ogg")) return "ogg";
  return "webm";
}

async function exportBackup() {
  if (!database) return;
  if (!state.notes.length) {
    showToast("还没有可以导出的便签", true);
    return;
  }
  showToast("正在整理完整备份，请稍等…");

  try {
    const attachmentRecords = [];
    for (const note of state.notes) {
      const attachments = await getAttachmentsForNote(note.id);
      for (const attachment of attachments) {
        attachmentRecords.push({
          id: attachment.id,
          noteId: attachment.noteId,
          name: attachment.name,
          mime: attachment.mime,
          size: attachment.size,
          kind: attachment.kind,
          duration: attachment.duration || null,
          createdAt: attachment.createdAt,
          dataUrl: await blobToDataUrl(attachment.blob),
        });
      }
    }

    const payload = {
      app: "class-notes",
      version: 1,
      exportedAt: new Date().toISOString(),
      notes: state.notes,
      attachments: attachmentRecords,
    };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const date = new Date();
    link.href = url;
    link.download = `课堂便签备份-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate()
    ).padStart(2, "0")}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast(`已导出 ${state.notes.length} 条便签`);
  } catch (error) {
    console.error(error);
    showToast("导出失败，可能是备份文件过大", true);
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function importBackup(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;

  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    if (payload.app !== "class-notes" || !Array.isArray(payload.notes) || !Array.isArray(payload.attachments)) {
      throw new Error("Invalid backup format");
    }

    if (
      state.notes.length &&
      !window.confirm("导入会与当前便签合并；相同记录会被备份内容覆盖。确定继续吗？")
    ) {
      return;
    }

    showToast("正在恢复备份…");
    const restoredAttachments = [];
    for (const attachment of payload.attachments) {
      if (!attachment.dataUrl) continue;
      const blob = await (await fetch(attachment.dataUrl)).blob();
      restoredAttachments.push({
        ...attachment,
        blob,
        dataUrl: undefined,
      });
    }

    await new Promise((resolve, reject) => {
      const transaction = database.transaction(["notes", "attachments"], "readwrite");
      const notesStore = transaction.objectStore("notes");
      const attachmentsStore = transaction.objectStore("attachments");
      payload.notes.forEach((note) => {
        if (!note || typeof note.id !== "string" || typeof note.title !== "string") return;
        notesStore.put(note);
      });
      restoredAttachments.forEach(({ dataUrl, ...attachment }) => attachmentsStore.put(attachment));
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });

    await refreshNotes();
    showToast(`已恢复 ${payload.notes.length} 条便签`);
  } catch (error) {
    console.error(error);
    showToast("无法识别这个备份文件", true);
  }
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  elements.toastText.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("show");
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), isError ? 4200 : 2800);
}

function closeDataMenu() {
  elements.dataMenu.hidden = true;
  elements.dataButton.setAttribute("aria-expanded", "false");
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && ["http:", "https:"].includes(window.location.protocol)) {
    navigator.serviceWorker.register("./sw.js").catch((error) => console.error("Service worker registration failed", error));
  }
}

function setupInstallPrompt() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  if (standalone) {
    elements.installButton.hidden = true;
    return;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    elements.installButton.hidden = false;
  });
}

async function installApp() {
  if (!deferredInstallPrompt) {
    showToast("请在浏览器菜单中选择“添加到主屏幕”");
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  elements.installButton.hidden = true;
}
