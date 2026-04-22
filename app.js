const CLASS_OPTIONS = {
  "6": ["6i1", "6i2"],
  "7": ["7i1", "7i2"],
  "8": ["8i1", "8i2", "8i3"],
};

const PART_CONFIG = {
  part1: { label: "Part 1", maxQuestions: 8, maxPoints: 4 },
  part2: { label: "Part 2", maxQuestions: 6, maxPoints: 3 },
  part3: { label: "Part 3", maxQuestions: 6, maxPoints: 3 },
};

const STORAGE_KEY = "local_exam_grading_app_v2";
const SETTINGS_KEY = "local_exam_grading_settings_v2";

const state = {
  records: {},
  selectedGrade: "",
  selectedClass: "",
  editingId: null,
  sortMode: "given",
  searchText: "",
  storageAvailable: true,
};

const collator = new Intl.Collator("vi-VN", {
  sensitivity: "base",
  ignorePunctuation: true,
  numeric: true,
});

const elements = {
  gradeSelect: document.getElementById("gradeSelect"),
  classSelect: document.getElementById("classSelect"),
  studentName: document.getElementById("studentName"),
  part1Correct: document.getElementById("part1Correct"),
  part2Correct: document.getElementById("part2Correct"),
  part3Correct: document.getElementById("part3Correct"),
  part1Score: document.getElementById("part1Score"),
  part2Score: document.getElementById("part2Score"),
  part3Score: document.getElementById("part3Score"),
  totalScore: document.getElementById("totalScore"),
  scoreForm: document.getElementById("scoreForm"),
  saveBtn: document.getElementById("saveBtn"),
  resetFormBtn: document.getElementById("resetFormBtn"),
  clearClassBtn: document.getElementById("clearClassBtn"),
  exportCurrentBtn: document.getElementById("exportCurrentBtn"),
  exportAllBtn: document.getElementById("exportAllBtn"),
  scoreTableBody: document.getElementById("scoreTableBody"),
  currentClassLabel: document.getElementById("currentClassLabel"),
  studentCount: document.getElementById("studentCount"),
  averageScore: document.getElementById("averageScore"),
  highestScore: document.getElementById("highestScore"),
  lowestScore: document.getElementById("lowestScore"),
  sortModeSelect: document.getElementById("sortModeSelect"),
  searchInput: document.getElementById("searchInput"),
  toast: document.getElementById("toast"),
  storageHint: document.getElementById("storageHint"),
};

function formatScore(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 2300);
}

function removeVietnameseTones(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function safeGetLocalStorage() {
  try {
    const testKey = "__grade_app_test__";
    localStorage.setItem(testKey, "1");
    localStorage.removeItem(testKey);
    return localStorage;
  } catch (error) {
    state.storageAvailable = false;
    return null;
  }
}

const storage = safeGetLocalStorage();

function loadState() {
  if (!storage) {
    state.records = {};
    state.selectedGrade = "";
    state.selectedClass = "";
    state.sortMode = "given";
    return;
  }

  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || "{}");
    const settings = JSON.parse(storage.getItem(SETTINGS_KEY) || "{}");
    state.records = saved && typeof saved === "object" ? saved : {};
    state.selectedGrade = settings.selectedGrade || "";
    state.selectedClass = settings.selectedClass || "";
    state.sortMode = settings.sortMode || "given";
  } catch (error) {
    state.records = {};
    state.selectedGrade = "";
    state.selectedClass = "";
    state.sortMode = "given";
  }
}

function saveState() {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(state.records));
  storage.setItem(
    SETTINGS_KEY,
    JSON.stringify({
      selectedGrade: state.selectedGrade,
      selectedClass: state.selectedClass,
      sortMode: state.sortMode,
    })
  );
}

function clampInteger(value, min, max) {
  if (value === "" || value === null || value === undefined) return 0;
  const num = Math.floor(Number(value));
  if (Number.isNaN(num)) return 0;
  return Math.min(max, Math.max(min, num));
}

function calcPartScore(correct, maxQuestions, maxPoints) {
  const safeCorrect = clampInteger(correct, 0, maxQuestions);
  return (safeCorrect / maxQuestions) * maxPoints;
}

function normalizeName(name) {
  return String(name || "").replace(/\s+/g, " ").trim();
}

function getNamePieces(fullName) {
  const normalized = normalizeName(fullName);
  const parts = normalized.split(" ").filter(Boolean);
  if (!parts.length) {
    return { full: "", surname: "", middle: "", given: "" };
  }

  return {
    full: normalized,
    surname: parts[0] || "",
    middle: parts.slice(1, -1).join(" "),
    given: parts[parts.length - 1] || "",
  };
}

function compareStudentsFactory(mode) {
  return (a, b) => {
    const aName = getNamePieces(a.fullName);
    const bName = getNamePieces(b.fullName);

    if (mode === "full") {
      return collator.compare(aName.full, bName.full);
    }

    return (
      collator.compare(aName.given, bName.given) ||
      collator.compare(aName.middle, bName.middle) ||
      collator.compare(aName.surname, bName.surname) ||
      collator.compare(aName.full, bName.full)
    );
  };
}

function getCurrentComparator() {
  return compareStudentsFactory(state.sortMode);
}

function getSearchableText(value) {
  return removeVietnameseTones(normalizeName(value)).toLowerCase();
}

function getCurrentClassRecords() {
  if (!state.selectedClass) return [];
  const classRecords = Array.isArray(state.records[state.selectedClass])
    ? state.records[state.selectedClass]
    : [];

  const keyword = getSearchableText(state.searchText);
  const filtered = keyword
    ? classRecords.filter((item) => getSearchableText(item.fullName).includes(keyword))
    : classRecords;

  return [...filtered].sort(getCurrentComparator());
}

function ensureClassBucket(className) {
  if (!Array.isArray(state.records[className])) {
    state.records[className] = [];
  }
}

function updateComputedScores() {
  const p1Correct = clampInteger(elements.part1Correct.value, 0, PART_CONFIG.part1.maxQuestions);
  const p2Correct = clampInteger(elements.part2Correct.value, 0, PART_CONFIG.part2.maxQuestions);
  const p3Correct = clampInteger(elements.part3Correct.value, 0, PART_CONFIG.part3.maxQuestions);

  const p1 = calcPartScore(p1Correct, PART_CONFIG.part1.maxQuestions, PART_CONFIG.part1.maxPoints);
  const p2 = calcPartScore(p2Correct, PART_CONFIG.part2.maxQuestions, PART_CONFIG.part2.maxPoints);
  const p3 = calcPartScore(p3Correct, PART_CONFIG.part3.maxQuestions, PART_CONFIG.part3.maxPoints);
  const total = p1 + p2 + p3;

  elements.part1Score.textContent = formatScore(p1);
  elements.part2Score.textContent = formatScore(p2);
  elements.part3Score.textContent = formatScore(p3);
  elements.totalScore.textContent = formatScore(total);

  return { p1Correct, p2Correct, p3Correct, p1, p2, p3, total };
}

function fillClassOptions(gradeValue) {
  const options = CLASS_OPTIONS[gradeValue] || [];
  elements.classSelect.innerHTML = '<option value="">Chọn lớp</option>';

  options.forEach((className) => {
    const option = document.createElement("option");
    option.value = className;
    option.textContent = className;
    elements.classSelect.appendChild(option);
  });

  elements.classSelect.disabled = !gradeValue;

  if (!options.includes(state.selectedClass)) {
    state.selectedClass = "";
    elements.classSelect.value = "";
  }
}

function resetForm(keepFocus = true) {
  state.editingId = null;
  elements.scoreForm.reset();
  elements.gradeSelect.value = state.selectedGrade;
  fillClassOptions(state.selectedGrade);
  elements.classSelect.value = state.selectedClass;
  elements.sortModeSelect.value = state.sortMode;
  elements.searchInput.value = state.searchText;
  updateComputedScores();
  elements.saveBtn.textContent = "Lưu học sinh";

  if (keepFocus) {
    elements.studentName.focus();
  }
}

function renderClassLabel() {
  if (!state.selectedClass) {
    elements.currentClassLabel.textContent = "Chưa chọn lớp";
    return;
  }
  elements.currentClassLabel.textContent = `Đang chấm: Khối ${state.selectedGrade} · Lớp ${state.selectedClass}`;
}

function renderStats(records) {
  const count = records.length;
  const totals = records.map((item) => Number(item.total || 0));
  const sum = totals.reduce((acc, cur) => acc + cur, 0);

  elements.studentCount.textContent = String(count);
  elements.averageScore.textContent = count ? formatScore(sum / count) : "0";
  elements.highestScore.textContent = count ? formatScore(Math.max(...totals)) : "0";
  elements.lowestScore.textContent = count ? formatScore(Math.min(...totals)) : "0";
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderTable() {
  renderClassLabel();

  if (!state.selectedClass) {
    elements.scoreTableBody.innerHTML = '<tr><td colspan="10" class="empty-state">Chọn khối và lớp để bắt đầu chấm điểm.</td></tr>';
    renderStats([]);
    return;
  }

  const records = getCurrentClassRecords();
  renderStats(records);

  if (!records.length) {
    elements.scoreTableBody.innerHTML = '<tr><td colspan="10" class="empty-state">Chưa có dữ liệu cho lớp này.</td></tr>';
    return;
  }

  elements.scoreTableBody.innerHTML = records
    .map(
      (item, index) => `
        <tr>
          <td class="numeric">${index + 1}</td>
          <td>${escapeHtml(item.fullName)}</td>
          <td class="numeric">${item.part1Correct}</td>
          <td class="numeric">${formatScore(item.part1Score)}</td>
          <td class="numeric">${item.part2Correct}</td>
          <td class="numeric">${formatScore(item.part2Score)}</td>
          <td class="numeric">${item.part3Correct}</td>
          <td class="numeric">${formatScore(item.part3Score)}</td>
          <td class="numeric"><span class="total-pill">${formatScore(item.total)}</span></td>
          <td>
            <div class="row-actions">
              <button class="icon-btn" data-action="edit" data-id="${item.id}">Sửa</button>
              <button class="icon-btn danger" data-action="delete" data-id="${item.id}">Xóa</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");
}

function makeRecord() {
  const fullName = normalizeName(elements.studentName.value);
  const computed = updateComputedScores();

  return {
    id: state.editingId || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    fullName,
    grade: state.selectedGrade,
    className: state.selectedClass,
    part1Correct: computed.p1Correct,
    part1Score: Number(computed.p1.toFixed(2)),
    part2Correct: computed.p2Correct,
    part2Score: Number(computed.p2.toFixed(2)),
    part3Correct: computed.p3Correct,
    part3Score: Number(computed.p3.toFixed(2)),
    total: Number(computed.total.toFixed(2)),
    updatedAt: new Date().toISOString(),
  };
}

function validateForm() {
  if (!state.selectedGrade) {
    showToast("Vui lòng chọn khối lớp.");
    elements.gradeSelect.focus();
    return false;
  }

  if (!state.selectedClass) {
    showToast("Vui lòng chọn lớp.");
    elements.classSelect.focus();
    return false;
  }

  const fullName = normalizeName(elements.studentName.value);
  if (!fullName) {
    showToast("Vui lòng nhập họ tên học sinh.");
    elements.studentName.focus();
    return false;
  }

  const p1 = clampInteger(elements.part1Correct.value, 0, PART_CONFIG.part1.maxQuestions);
  const p2 = clampInteger(elements.part2Correct.value, 0, PART_CONFIG.part2.maxQuestions);
  const p3 = clampInteger(elements.part3Correct.value, 0, PART_CONFIG.part3.maxQuestions);

  elements.part1Correct.value = p1;
  elements.part2Correct.value = p2;
  elements.part3Correct.value = p3;

  return true;
}

function upsertRecord(event) {
  event.preventDefault();
  if (!validateForm()) return;

  ensureClassBucket(state.selectedClass);
  const record = makeRecord();
  const bucket = state.records[state.selectedClass];
  const wasEditing = Boolean(state.editingId);

  const duplicateIndex = bucket.findIndex(
    (item) => getSearchableText(item.fullName) === getSearchableText(record.fullName) && item.id !== record.id
  );

  if (duplicateIndex !== -1) {
    const shouldReplace = window.confirm(
      `Học sinh "${record.fullName}" đã tồn tại trong lớp ${state.selectedClass}. Bạn có muốn ghi đè điểm cũ không?`
    );
    if (!shouldReplace) return;
    bucket[duplicateIndex] = { ...bucket[duplicateIndex], ...record };
  } else {
    const editingIndex = bucket.findIndex((item) => item.id === record.id);
    if (editingIndex !== -1) {
      bucket[editingIndex] = record;
    } else {
      bucket.push(record);
    }
  }

  saveState();
  renderTable();
  resetForm(true);
  showToast(wasEditing ? "Đã cập nhật điểm học sinh." : "Đã lưu điểm học sinh.");
}

function editRecord(id) {
  const bucket = state.records[state.selectedClass] || [];
  const record = bucket.find((item) => item.id === id);
  if (!record) return;

  state.editingId = record.id;
  elements.studentName.value = record.fullName;
  elements.part1Correct.value = record.part1Correct;
  elements.part2Correct.value = record.part2Correct;
  elements.part3Correct.value = record.part3Correct;
  elements.saveBtn.textContent = "Cập nhật học sinh";
  updateComputedScores();
  elements.studentName.focus();
  showToast(`Đang sửa: ${record.fullName}`);
}

function deleteRecord(id) {
  const bucket = state.records[state.selectedClass] || [];
  const record = bucket.find((item) => item.id === id);
  if (!record) return;

  const ok = window.confirm(`Xóa học sinh "${record.fullName}" khỏi lớp ${state.selectedClass}?`);
  if (!ok) return;

  state.records[state.selectedClass] = bucket.filter((item) => item.id !== id);
  saveState();
  renderTable();
  if (state.editingId === id) {
    resetForm();
  }
  showToast("Đã xóa học sinh.");
}

function clearCurrentClass() {
  if (!state.selectedClass) {
    showToast("Hãy chọn lớp trước khi xóa dữ liệu.");
    return;
  }

  const count = (state.records[state.selectedClass] || []).length;
  if (!count) {
    showToast("Lớp này chưa có dữ liệu để xóa.");
    return;
  }

  const ok = window.confirm(`Xóa toàn bộ ${count} học sinh của lớp ${state.selectedClass}?`);
  if (!ok) return;

  state.records[state.selectedClass] = [];
  saveState();
  renderTable();
  resetForm();
  showToast(`Đã xóa dữ liệu lớp ${state.selectedClass}.`);
}

function getSortedRecordsForClass(className, mode = state.sortMode) {
  const records = Array.isArray(state.records[className]) ? state.records[className] : [];
  return [...records].sort(compareStudentsFactory(mode));
}

function sanitizeSheetName(name) {
  return String(name || "Sheet")
    .replace(/[\\/?*\[\]:]/g, "-")
    .slice(0, 31);
}

function toExcelColumnName(index) {
  let result = "";
  let current = index + 1;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    current = Math.floor((current - 1) / 26);
  }
  return result;
}

function escapeXml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildSheetRows(records) {
  const header = ["STT", "Họ và tên", "Tổng điểm"];
  const dataRows = records.map((item, index) => [
    index + 1,
    item.fullName,
    Number(item.total),
  ]);
  return [header, ...dataRows];
}

function buildSheetXml(rows) {
  const columnWidths = [8, 32, 12];
  const colsXml = columnWidths
    .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`)
    .join("");

  const sheetDataXml = rows
    .map((row, rowIndex) => {
      const cellsXml = row
        .map((value, colIndex) => {
          const cellRef = `${toExcelColumnName(colIndex)}${rowIndex + 1}`;
          const isHeader = rowIndex === 0;
          const styleIndex = isHeader ? 1 : colIndex === 1 ? 2 : 3;

          if (typeof value === "number") {
            return `<c r="${cellRef}" s="${styleIndex}"><v>${value}</v></c>`;
          }

          return `<c r="${cellRef}" t="inlineStr" s="${styleIndex}"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cellsXml}</row>`;
    })
    .join("");

  const dimensionRef = `A1:C${Math.max(rows.length, 1)}`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="${dimensionRef}"/>
  <sheetViews>
    <sheetView workbookViewId="0"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${colsXml}</cols>
  <sheetData>${sheetDataXml}</sheetData>
</worksheet>`;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font>
      <sz val="11"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDDEBFF"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border>
      <left/><right/><top/><bottom/><diagonal/>
    </border>
    <border>
      <left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

function buildWorkbookFiles(sheetEntries) {
  const workbookSheetsXml = sheetEntries
    .map(
      (sheet, index) =>
        `<sheet name="${escapeXml(sanitizeSheetName(sheet.sheetName))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
    )
    .join("");

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml}</sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheetEntries
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
    )
    .join("")}
  <Relationship Id="rId${sheetEntries.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetEntries
    .map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("")}
</Types>`;

  const files = [
    { path: "[Content_Types].xml", content: contentTypesXml },
    { path: "_rels/.rels", content: rootRelsXml },
    { path: "xl/workbook.xml", content: workbookXml },
    { path: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { path: "xl/styles.xml", content: buildStylesXml() },
  ];

  sheetEntries.forEach((sheet, index) => {
    files.push({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      content: buildSheetXml(sheet.rows),
    });
  });

  return files;
}

function makeCrc32Table() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
}

const CRC32_TABLE = makeCrc32Table();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatUint8Arrays(chunks) {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  chunks.forEach((chunk) => {
    merged.set(chunk, offset);
    offset += chunk.length;
  });
  return merged;
}

function writeUInt16LE(view, offset, value) {
  view.setUint16(offset, value, true);
}

function writeUInt32LE(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}

function createZipStore(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  files.forEach((file) => {
    const nameBytes = encoder.encode(file.path);
    const dataBytes = encoder.encode(file.content);
    const fileCrc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    writeUInt32LE(localView, 0, 0x04034b50);
    writeUInt16LE(localView, 4, 20);
    writeUInt16LE(localView, 6, 0);
    writeUInt16LE(localView, 8, 0);
    writeUInt16LE(localView, 10, 0);
    writeUInt16LE(localView, 12, 0);
    writeUInt32LE(localView, 14, fileCrc);
    writeUInt32LE(localView, 18, dataBytes.length);
    writeUInt32LE(localView, 22, dataBytes.length);
    writeUInt16LE(localView, 26, nameBytes.length);
    writeUInt16LE(localView, 28, 0);
    localHeader.set(nameBytes, 30);
    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    writeUInt32LE(centralView, 0, 0x02014b50);
    writeUInt16LE(centralView, 4, 20);
    writeUInt16LE(centralView, 6, 20);
    writeUInt16LE(centralView, 8, 0);
    writeUInt16LE(centralView, 10, 0);
    writeUInt16LE(centralView, 12, 0);
    writeUInt16LE(centralView, 14, 0);
    writeUInt32LE(centralView, 16, fileCrc);
    writeUInt32LE(centralView, 20, dataBytes.length);
    writeUInt32LE(centralView, 24, dataBytes.length);
    writeUInt16LE(centralView, 28, nameBytes.length);
    writeUInt16LE(centralView, 30, 0);
    writeUInt16LE(centralView, 32, 0);
    writeUInt16LE(centralView, 34, 0);
    writeUInt16LE(centralView, 36, 0);
    writeUInt32LE(centralView, 38, 0);
    writeUInt32LE(centralView, 42, offset);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);

    offset += localHeader.length + dataBytes.length;
  });

  const centralDirectory = concatUint8Arrays(centralParts);
  const localSection = concatUint8Arrays(localParts);

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  writeUInt32LE(eocdView, 0, 0x06054b50);
  writeUInt16LE(eocdView, 4, 0);
  writeUInt16LE(eocdView, 6, 0);
  writeUInt16LE(eocdView, 8, files.length);
  writeUInt16LE(eocdView, 10, files.length);
  writeUInt32LE(eocdView, 12, centralDirectory.length);
  writeUInt32LE(eocdView, 16, localSection.length);
  writeUInt16LE(eocdView, 20, 0);

  return concatUint8Arrays([localSection, centralDirectory, eocd]);
}

function downloadBytes(bytes, filename, mimeType) {
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportWorkbook(sheetEntries, fileLabel) {
  if (!sheetEntries.length) {
    showToast("Chưa có dữ liệu để xuất file.");
    return;
  }

  const files = buildWorkbookFiles(sheetEntries);
  const zipBytes = createZipStore(files);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${fileLabel}-${dateStamp}.xlsx`;

  downloadBytes(
    zipBytes,
    filename,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
}

function exportCurrentClass() {
  if (!state.selectedClass) {
    showToast("Hãy chọn lớp trước khi xuất file.");
    return;
  }

  const records = getSortedRecordsForClass(state.selectedClass, state.sortMode);
  if (!records.length) {
    showToast("Lớp này chưa có dữ liệu để xuất.");
    return;
  }

  exportWorkbook(
    [
      {
        sheetName: state.selectedClass,
        rows: buildSheetRows(records),
      },
    ],
    `bang-diem-${state.selectedClass}`
  );
  showToast(`Đã xuất file .xlsx lớp ${state.selectedClass}.`);
}

function exportAllClasses() {
  const classNames = Object.keys(state.records)
    .filter((className) => Array.isArray(state.records[className]) && state.records[className].length)
    .sort((a, b) => collator.compare(a, b));

  if (!classNames.length) {
    showToast("Chưa có dữ liệu để xuất file.");
    return;
  }

  exportWorkbook(
    classNames.map((className) => ({
      sheetName: className,
      rows: buildSheetRows(getSortedRecordsForClass(className, state.sortMode)),
    })),
    "bang-diem-tat-ca-lop"
  );
  showToast("Đã xuất file .xlsx cho tất cả các lớp.");
}

function handleTableAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "edit") {
    editRecord(id);
  } else if (action === "delete") {
    deleteRecord(id);
  }
}

function bindEvents() {
  [elements.part1Correct, elements.part2Correct, elements.part3Correct].forEach((input) => {
    input.addEventListener("input", updateComputedScores);
    input.addEventListener("blur", () => {
      const max = Number(input.max || 0);
      input.value = clampInteger(input.value, 0, max);
      updateComputedScores();
    });
  });

  elements.gradeSelect.addEventListener("change", (event) => {
    state.selectedGrade = event.target.value;
    state.selectedClass = "";
    fillClassOptions(state.selectedGrade);
    saveState();
    renderTable();
    resetForm(false);
  });

  elements.classSelect.addEventListener("change", (event) => {
    state.selectedClass = event.target.value;
    saveState();
    renderTable();
    resetForm(false);
    elements.studentName.focus();
  });

  elements.scoreForm.addEventListener("submit", upsertRecord);
  elements.resetFormBtn.addEventListener("click", () => resetForm());
  elements.clearClassBtn.addEventListener("click", clearCurrentClass);
  elements.exportCurrentBtn.addEventListener("click", exportCurrentClass);
  elements.exportAllBtn.addEventListener("click", exportAllClasses);
  elements.scoreTableBody.addEventListener("click", handleTableAction);

  elements.sortModeSelect.addEventListener("change", (event) => {
    state.sortMode = event.target.value;
    saveState();
    renderTable();
  });

  elements.searchInput.addEventListener("input", (event) => {
    state.searchText = event.target.value;
    renderTable();
  });

  const inputOrder = [
    elements.studentName,
    elements.part1Correct,
    elements.part2Correct,
    elements.part3Correct,
  ];

  inputOrder.forEach((input, index) => {
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const next = inputOrder[index + 1];
      if (next) {
        next.focus();
        if (typeof next.select === "function") next.select();
      } else {
        elements.scoreForm.requestSubmit();
      }
    });
  });
}

function init() {
  loadState();
  elements.storageHint.textContent = state.storageAvailable
    ? ""
    : "Trình duyệt hiện không cho localStorage ở chế độ này. Dữ liệu chỉ giữ tạm trong phiên đang mở.";

  elements.gradeSelect.value = state.selectedGrade;
  elements.sortModeSelect.value = state.sortMode;
  fillClassOptions(state.selectedGrade);
  elements.classSelect.value = state.selectedClass;

  bindEvents();
  updateComputedScores();
  renderTable();
}

init();
