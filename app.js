/* global pdfjsLib */

const STATUS = {
  P: "present", PRESENT: "present", A: "absent", ABSENT: "absent",
  NU: "pending", "NOT UPDATED": "pending", E: "excused", EXEMPTION: "excused",
  L: "excused", "LATE ADMISSION": "excused"
};
const ATTENDANCE_TARGET = 80;

const elements = {
  file: document.querySelector("#pdf-file"), dropZone: document.querySelector("#drop-zone"),
  message: document.querySelector("#message"), results: document.querySelector("#results"),
  help: document.querySelector("#help"), reportName: document.querySelector("#report-name"),
  reportMeta: document.querySelector("#report-meta"), subjectsCount: document.querySelector("#subjects-count"),
  lecturesCount: document.querySelector("#lectures-count"), overallPercent: document.querySelector("#overall-percent"),
  overallDetail: document.querySelector("#overall-detail"), pendingCount: document.querySelector("#pending-count"),
  rows: document.querySelector("#subject-rows"), search: document.querySelector("#subject-search"),
  reset: document.querySelector("#reset-button")
};

let currentSubjects = [];

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

elements.file.addEventListener("change", (event) => handleFile(event.target.files[0]));
elements.reset.addEventListener("click", reset);
elements.search.addEventListener("input", () => renderRows(currentSubjects));

["dragenter", "dragover"].forEach((eventName) => elements.dropZone.addEventListener(eventName, (event) => {
  event.preventDefault();
  elements.dropZone.classList.add("is-dragging");
}));
["dragleave", "drop"].forEach((eventName) => elements.dropZone.addEventListener(eventName, (event) => {
  event.preventDefault();
  elements.dropZone.classList.remove("is-dragging");
}));
elements.dropZone.addEventListener("drop", (event) => handleFile(event.dataTransfer.files[0]));

async function handleFile(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    return showMessage("Please choose a PDF attendance report.", "error");
  }
  if (!window.pdfjsLib) return showMessage("The PDF reader could not load. Please check your internet connection and try again.", "error");

  setLoading(true, `Reading ${file.name}...`);
  try {
    const text = await extractText(file);
    const records = parseAttendanceRows(text);
    if (!records.length) {
      throw new Error("No attendance rows were found. This tool needs a text-based, detailed report with course, date, time, and status columns.");
    }
    currentSubjects = summarize(records);
    renderReport(file.name, records, currentSubjects);
  } catch (error) {
    showMessage(error.message || "We couldn't read that PDF.", "error");
  } finally {
    setLoading(false);
  }
}

async function extractText(file) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const lines = groupTextItemsIntoLines(content.items);
    pages.push(lines.join("\n"));
  }
  return pages.join("\n");
}

function groupTextItemsIntoLines(items) {
  const lines = [];
  for (const item of items) {
    const y = Math.round(item.transform[5]);
    let line = lines.find((candidate) => Math.abs(candidate.y - y) <= 2);
    if (!line) { line = { y, items: [] }; lines.push(line); }
    line.items.push({ x: item.transform[4], text: item.str });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map((line) => line.items.sort((a, b) => a.x - b.x).map((item) => item.text).join(" ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function parseAttendanceRows(text) {
  const cleaned = text.replace(/\r/g, "").replace(/[\t ]+/g, " ");
  const rowPattern = /(?:^|\n)\s*(\d+)\s+(.+?)\s*([A-Z]{1,5}\d{1,4})\s+(\d{3,})\s+([A-Z][a-z]{2}\s+\d{1,2},\s+\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?\s+[AP]M)\s+(\d{1,2}:\d{2}(?::\d{2})?\s+[AP]M)\s+(P|A|E|L|NU|Present|Absent|Exemption|Late Admission|Not Updated|PRESENT|ABSENT|EXEMPTION|LATE ADMISSION|NOT UPDATED)\s*(?=\n|$)/g;
  const records = [];
  for (const match of cleaned.matchAll(rowPattern)) {
    const subject = cleanSubject(match[2]);
    const rawStatus = match[8].toUpperCase();
    if (subject && STATUS[rawStatus]) records.push({ subject, status: STATUS[rawStatus] });
  }
  return records;
}

function cleanSubject(value) {
  return value
    .replace(/\s+/g, " ")
    .replace(/\s+([,;:.])/g, "$1")
    .trim();
}

function summarize(records) {
  const subjectMap = new Map();
  records.forEach((record) => {
    if (!subjectMap.has(record.subject)) subjectMap.set(record.subject, { name: record.subject, total: 0, present: 0, absent: 0, pending: 0, excused: 0 });
    const item = subjectMap.get(record.subject);
    item.total += 1;
    item[record.status] += 1;
  });
  return [...subjectMap.values()]
    .map((item) => ({ ...item, finalized: item.present + item.absent, percent: item.present + item.absent ? (item.present / (item.present + item.absent)) * 100 : null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function renderReport(fileName, records, subjects) {
  const totals = subjects.reduce((sum, item) => ({
    total: sum.total + item.total, present: sum.present + item.present, absent: sum.absent + item.absent,
    pending: sum.pending + item.pending, excused: sum.excused + item.excused
  }), { total: 0, present: 0, absent: 0, pending: 0, excused: 0 });
  const finalized = totals.present + totals.absent;
  const overall = finalized ? (totals.present / finalized) * 100 : null;
  elements.reportName.textContent = fileName.replace(/\.pdf$/i, "");
  elements.reportMeta.textContent = `${records.length} attendance rows read from your report`;
  elements.subjectsCount.textContent = subjects.length;
  elements.lecturesCount.textContent = totals.total;
  elements.pendingCount.textContent = totals.pending;
  elements.overallPercent.textContent = overall === null ? "--" : `${overall.toFixed(1)}%`;
  elements.overallDetail.textContent = finalized ? `${totals.present} present out of ${finalized} finalized` : "No finalized lectures";
  elements.search.value = "";
  renderRows(subjects);
  elements.message.hidden = true;
  elements.results.hidden = false;
  elements.help.hidden = true;
  elements.results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderRows(subjects) {
  const query = elements.search.value.trim().toLowerCase();
  const visible = subjects.filter((subject) => subject.name.toLowerCase().includes(query));
  elements.rows.replaceChildren(...visible.map((subject) => {
    const row = document.createElement("tr");
    const percent = subject.percent === null ? "--" : `${subject.percent.toFixed(1)}%`;
    const state = subject.percent === null ? "neutral" : subject.percent >= ATTENDANCE_TARGET ? "good" : subject.percent >= 70 ? "watch" : "low";
    row.innerHTML = `<th scope="row">${escapeHtml(subject.name)}</th><td data-label="Lectures held">${subject.total}</td><td data-label="Present">${subject.present}</td><td data-label="Absent">${subject.absent}</td><td data-label="Pending">${subject.pending}</td><td data-label="Attendance"><span class="percentage ${state}">${percent}</span></td><td data-label="Can miss (80%)">${renderMissableLectures(subject)}</td>`;
    return row;
  }));
  if (!visible.length) elements.rows.innerHTML = '<tr><td colspan="7" class="empty">No matching subjects.</td></tr>';
}

function renderMissableLectures(subject) {
  if (!subject.finalized) return '<span class="missable neutral">--</span>';
  if (subject.percent < ATTENDANCE_TARGET) return `<span class="missable below">Below ${ATTENDANCE_TARGET}%</span>`;
  const allowed = Math.floor((subject.present / (ATTENDANCE_TARGET / 100)) - subject.finalized + 1e-9);
  return `<span class="missable safe">${allowed} more</span>`;
}

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" })[character]);
}

function setLoading(isLoading, text = "") {
  elements.dropZone.classList.toggle("is-loading", isLoading);
  elements.file.disabled = isLoading;
  if (isLoading) showMessage(text, "loading");
}

function showMessage(text, type) {
  elements.message.textContent = text;
  elements.message.className = `message ${type}`;
  elements.message.hidden = false;
}

function reset() {
  elements.file.value = "";
  elements.results.hidden = true;
  elements.help.hidden = false;
  elements.message.hidden = true;
  currentSubjects = [];
  window.scrollTo({ top: 0, behavior: "smooth" });
}
