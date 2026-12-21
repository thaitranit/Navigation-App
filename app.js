(function () {
  "use strict";

  const PAGE_SIZE = 200;
  const DEFAULT_TASK_MAP_URL = "scene_task_map.txt";
  const CUSTOM_SHEET_NAME = "Entry & Approaching Logic";

  let sceneTaskMap = new Map();
  let lastParsedJson = null;
  let currentResult = null;
  let currentBaseName = "";
  let currentSheetIndex = 0;
  let currentTaskFilter = "";
  let currentPage = 1;
  let customTaskFilter = "";
  let customConditionFilter = "";
  let customPage = 1;

  // DOM elements
  const taskMapStatus = document.getElementById("taskMapStatus");
  const uploadTxtBtn = document.getElementById("uploadTxtBtn");
  const txtFileInput = document.getElementById("txtFileInput");

  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  const fileInfo = document.getElementById("fileInfo");
  const errorBanner = document.getElementById("errorBanner");
  const loadingBox = document.getElementById("loadingBox");
  const loadingText = document.getElementById("loadingText");
  const resultsSection = document.getElementById("resultsSection");

  const metricTotal = document.getElementById("metricTotal");
  const metricValid = document.getElementById("metricValid");
  const metricInvalid = document.getElementById("metricInvalid");
  const metricErrors = document.getElementById("metricErrors");

  const downloadBtn = document.getElementById("downloadBtn");
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabSummary = document.getElementById("tabSummary");
  const tabTasks = document.getElementById("tabTasks");
  const tabDetails = document.getElementById("tabDetails");
  const tabCustom = document.getElementById("tabCustom");
  const customTabBtn = document.getElementById("customTabBtn");

  const onlyErrorsToggle = document.getElementById("onlyErrorsToggle");
  const summaryTableBody = document.getElementById("summaryTableBody");

  const taskSearchInput = document.getElementById("taskSearchInput");
  const taskSummaryEmpty = document.getElementById("taskSummaryEmpty");
  const taskSummaryWrap = document.getElementById("taskSummaryWrap");
  const taskSummaryTableBody = document.getElementById("taskSummaryTableBody");

  const sheetSelect = document.getElementById("sheetSelect");
  const taskFilterSelect = document.getElementById("taskFilterSelect");
  const searchInput = document.getElementById("searchInput");
  const detailMeta = document.getElementById("detailMeta");
  const detailEmpty = document.getElementById("detailEmpty");
  const detailTableWrap = document.getElementById("detailTableWrap");
  const detailTableHead = document.getElementById("detailTableHead");
  const detailTableBody = document.getElementById("detailTableBody");
  const paginationBar = document.getElementById("paginationBar");
  const prevPageBtn = document.getElementById("prevPageBtn");
  const nextPageBtn = document.getElementById("nextPageBtn");
  const pageInfo = document.getElementById("pageInfo");

  const customConditionFilterEl = document.getElementById("customConditionFilter");
  const customTaskFilterSelect = document.getElementById("customTaskFilterSelect");
  const customSearchInput = document.getElementById("customSearchInput");
  const customMeta = document.getElementById("customMeta");
  const customEmpty = document.getElementById("customEmpty");
  const customTableWrap = document.getElementById("customTableWrap");
  const customTableHead = document.getElementById("customTableHead");
  const customTableBody = document.getElementById("customTableBody");
  const customPaginationBar = document.getElementById("customPaginationBar");
  const customPrevPageBtn = document.getElementById("customPrevPageBtn");
  const customNextPageBtn = document.getElementById("customNextPageBtn");
  const customPageInfo = document.getElementById("customPageInfo");

  function showError(msg) {
    errorBanner.textContent = msg;
    errorBanner.classList.remove("hidden");
  }

  function clearError() {
    errorBanner.textContent = "";
    errorBanner.classList.add("hidden");
  }

  function setLoading(isLoading, text) {
    if (isLoading) {
      loadingText.textContent = text || "Đang xử lý...";
      loadingBox.classList.remove("hidden");
    } else {
      loadingBox.classList.add("hidden");
    }
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString("vi-VN");
  }

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function switchTab(tabName) {
    tabBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    tabSummary.classList.toggle("hidden", tabName !== "summary");
    tabTasks.classList.toggle("hidden", tabName !== "tasks");
    tabDetails.classList.toggle("hidden", tabName !== "details");
    tabCustom.classList.toggle("hidden", tabName !== "custom");
  }

  function applySceneTaskText(rawText, sourceLabel) {
    const parsed = window.VQAValidator.parseSceneTaskTxt(rawText);
    sceneTaskMap = parsed.map;
    if (parsed.uniqueEntries > 0) {
      taskMapStatus.innerHTML = `Đã nạp danh sách Task từ <strong>${escapeHtml(sourceLabel)}</strong>: <strong>${formatNumber(parsed.uniqueEntries)}</strong> scene/frame (<strong>${formatNumber(parsed.uniqueTasks)}</strong> task).`;
    } else {
      taskMapStatus.textContent = `File ${sourceLabel} không có dòng ánh xạ Scene/Frame → Task hợp lệ.`;
    }

    // Nếu người dùng đã upload JSON trước đó, tự động chạy lại để cập nhật cột Task
    if (lastParsedJson !== null) {
      currentResult = window.VQAValidator.validateVqaContent(lastParsedJson, sceneTaskMap);
      renderResults(false);
    }
  }

  async function loadDefaultTaskMap() {
    try {
      const resp = await fetch(DEFAULT_TASK_MAP_URL, { cache: "no-cache" });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const text = await resp.text();
      applySceneTaskText(text, DEFAULT_TASK_MAP_URL);
    } catch (_err) {
      sceneTaskMap = new Map();
      taskMapStatus.textContent =
        "Chưa nạp được scene_task_map.txt mặc định (bạn có thể bấm nút bên phải để chọn file .txt thủ công).";
    }
  }

  function handleTxtFile(file) {
    if (!file) return;
    clearError();
    const reader = new FileReader();
    reader.onerror = () => showError("Không thể đọc file .txt danh sách Task.");
    reader.onload = (e) => {
      applySceneTaskText(e.target.result, file.name);
    };
    reader.readAsText(file, "utf-8");
  }

  function handleFile(file) {
    if (!file) return;
    clearError();

    if (!file.name.toLowerCase().endsWith(".json")) {
      showError("Vui lòng chọn file có định dạng .json.");
      return;
    }

    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    fileInfo.textContent = `File đã chọn: ${file.name} (${sizeMB} MB)`;
    fileInfo.classList.remove("hidden");

    currentBaseName = file.name.replace(/\.json$/i, "");
    resultsSection.classList.add("hidden");
    setLoading(true, `Đang đọc và kiểm tra file "${file.name}"...`);

    const reader = new FileReader();
    reader.onerror = () => {
      setLoading(false);
      showError("Không thể đọc file từ thiết bị.");
    };
    reader.onload = (e) => {
      setTimeout(() => {
        try {
          const content = JSON.parse(e.target.result);
          lastParsedJson = content;
          currentResult = window.VQAValidator.validateVqaContent(content, sceneTaskMap);
          renderResults(true);
          setLoading(false);
          resultsSection.classList.remove("hidden");
        } catch (err) {
          setLoading(false);
          showError(`Lỗi đọc/parse JSON: ${err.message}`);
        }
      }, 30);
    };
    reader.readAsText(file, "utf-8");
  }

  function populateTaskFilterOptions() {
    taskFilterSelect.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "";
    allOpt.textContent = "Tất cả Task";
    taskFilterSelect.appendChild(allOpt);

    if (!currentResult || !currentResult.hasTaskMap) {
      taskFilterSelect.classList.add("hidden");
      currentTaskFilter = "";
      return;
    }

    taskFilterSelect.classList.remove("hidden");
    for (const item of currentResult.taskSummary) {
      const opt = document.createElement("option");
      opt.value = item.task;
      opt.textContent = `${item.task} (${formatNumber(item.errorRows)} dòng lỗi)`;
      taskFilterSelect.appendChild(opt);
    }
    taskFilterSelect.value = currentTaskFilter;

    customTaskFilterSelect.innerHTML = "";
    const allCustomOpt = document.createElement("option");
    allCustomOpt.value = "";
    allCustomOpt.textContent = "Tất cả Task";
    customTaskFilterSelect.appendChild(allCustomOpt);
    if (currentResult && currentResult.hasTaskMap) {
      customTaskFilterSelect.classList.remove("hidden");
      for (const item of currentResult.taskSummary) {
        const opt = document.createElement("option");
        opt.value = item.task;
        opt.textContent = `${item.task} (${formatNumber(item.errorRows)} dòng lỗi)`;
        customTaskFilterSelect.appendChild(opt);
      }
      customTaskFilterSelect.value = customTaskFilter;
    } else {
      customTaskFilterSelect.classList.add("hidden");
      customTaskFilter = "";
    }
  }

  function renderResults(resetView) {
    if (!currentResult) return;

    const { totalItems, validCount, invalidCount, sheetsData } = currentResult;
    const totalErrorRows = sheetsData.reduce((acc, s) => acc + s.rows.length, 0);

    metricTotal.textContent = formatNumber(totalItems);
    metricValid.textContent = formatNumber(validCount);
    metricInvalid.textContent = formatNumber(invalidCount);
    metricErrors.textContent = formatNumber(totalErrorRows);

    downloadBtn.textContent = `Tải báo cáo Excel (vqa_error_report_${currentBaseName}.xlsx)`;

    sheetSelect.innerHTML = "";
    let firstErrorIdx = 0;
    let foundErrorSheet = false;
    sheetsData.forEach((sheet, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${sheet.name} (${formatNumber(sheet.rows.length)} lỗi)`;
      sheetSelect.appendChild(opt);
      if (!foundErrorSheet && sheet.rows.length > 0) {
        firstErrorIdx = idx;
        foundErrorSheet = true;
      }
    });

    if (resetView) {
      currentSheetIndex = firstErrorIdx;
      currentTaskFilter = "";
      customTaskFilter = "";
      customConditionFilter = "";
      searchInput.value = "";
      taskSearchInput.value = "";
      customSearchInput.value = "";
      customConditionFilterEl.value = "";
      currentPage = 1;
      customPage = 1;
    }

    const customSheet = sheetsData.find((s) => s.name === CUSTOM_SHEET_NAME);
    const customCount = customSheet ? customSheet.rows.length : 0;
    customTabBtn.textContent = `Entry & Approaching (${formatNumber(customCount)})`;

    sheetSelect.value = String(currentSheetIndex);
    populateTaskFilterOptions();

    renderSummaryTable();
    renderTaskSummaryTable();
    renderDetailTable();
    renderCustomTab();
    if (resetView) {
      switchTab("summary");
    }
  }

  function renderSummaryTable() {
    if (!currentResult) return;
    const onlyErrors = onlyErrorsToggle.checked;
    const rowsHtml = [];

    currentResult.sheetsData.forEach((sheet, idx) => {
      const count = sheet.rows.length;
      if (onlyErrors && count === 0) return;

      const badge =
        count > 0
          ? `<span class="badge badge-err">Có lỗi</span>`
          : `<span class="badge badge-ok">Đạt</span>`;

      rowsHtml.push(`
        <tr class="summary-row" data-sheet-index="${idx}">
          <td><strong>${escapeHtml(sheet.name)}</strong></td>
          <td class="num-col">${formatNumber(count)}</td>
          <td>${badge}</td>
          <td><button type="button" class="link-btn" data-open-sheet="${idx}">Xem chi tiết</button></td>
        </tr>
      `);
    });

    if (rowsHtml.length === 0) {
      summaryTableBody.innerHTML = `<tr><td colspan="4" class="empty-cell">Không có nhóm lỗi nào phát sinh.</td></tr>`;
    } else {
      summaryTableBody.innerHTML = rowsHtml.join("");
    }
  }

  function renderTaskSummaryTable() {
    if (!currentResult) return;

    if (!currentResult.hasTaskMap) {
      taskSummaryEmpty.textContent =
        "Chưa có danh sách Scene → Task. Hãy nạp file scene_task_map.txt để thống kê lỗi theo Task.";
      taskSummaryEmpty.classList.remove("hidden");
      taskSummaryWrap.classList.add("hidden");
      return;
    }

    const query = taskSearchInput.value.trim().toLowerCase();
    const list = currentResult.taskSummary.filter((item) =>
      !query || item.task.toLowerCase().includes(query)
    );

    if (currentResult.taskSummary.length === 0) {
      taskSummaryEmpty.textContent = "Không phát hiện bản ghi lỗi nào trong file JSON.";
      taskSummaryEmpty.classList.remove("hidden");
      taskSummaryWrap.classList.add("hidden");
      return;
    }

    taskSummaryEmpty.classList.add("hidden");
    taskSummaryWrap.classList.remove("hidden");

    if (list.length === 0) {
      taskSummaryTableBody.innerHTML = `<tr><td colspan="4" class="empty-cell">Không tìm thấy Task nào khớp với từ khóa.</td></tr>`;
      return;
    }

    taskSummaryTableBody.innerHTML = list
      .map(
        (item) => `
      <tr>
        <td><strong>${escapeHtml(item.task)}</strong></td>
        <td class="num-col">${formatNumber(item.errorRecords)}</td>
        <td class="num-col">${formatNumber(item.errorRows)}</td>
        <td><button type="button" class="link-btn" data-filter-task="${escapeHtml(item.task)}">Lọc lỗi Task này</button></td>
      </tr>
    `
      )
      .join("");
  }

  function getFilteredRows(sheet) {
    let rows = sheet.rows;
    if (currentResult && currentResult.hasTaskMap && currentTaskFilter) {
      rows = rows.filter((row) => String(row[0] ?? "") === currentTaskFilter);
    }
    const query = searchInput.value.trim().toLowerCase();
    if (query) {
      rows = rows.filter((row) =>
        row.some((cell) => String(cell ?? "").toLowerCase().includes(query))
      );
    }
    return rows;
  }

  function renderDetailTable() {
    if (!currentResult) return;
    const sheet = currentResult.sheetsData[currentSheetIndex];
    if (!sheet) return;

    const filteredRows = getFilteredRows(sheet);
    const totalFiltered = filteredRows.length;
    const totalRaw = sheet.rows.length;

    if (totalRaw === 0) {
      detailMeta.textContent = "";
      detailEmpty.textContent = `Không phát hiện lỗi nào trong nhóm "${sheet.name}".`;
      detailEmpty.classList.remove("hidden");
      detailTableWrap.classList.add("hidden");
      paginationBar.classList.add("hidden");
      return;
    }

    if (totalFiltered === 0) {
      detailMeta.textContent = `0 / ${formatNumber(totalRaw)} dòng lỗi khớp với bộ lọc.`;
      detailEmpty.textContent = "Không có dòng lỗi nào khớp với Task / từ khóa đang chọn.";
      detailEmpty.classList.remove("hidden");
      detailTableWrap.classList.add("hidden");
      paginationBar.classList.add("hidden");
      return;
    }

    detailEmpty.classList.add("hidden");
    detailTableWrap.classList.remove("hidden");

    const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const start = (currentPage - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, totalFiltered);
    const pageRows = filteredRows.slice(start, end);

    detailMeta.textContent = `Đang hiển thị ${formatNumber(start + 1)}–${formatNumber(end)} trên tổng ${formatNumber(totalFiltered)} dòng (gốc: ${formatNumber(totalRaw)} lỗi).`;

    detailTableHead.innerHTML = `<tr>${sheet.headers
      .map((h) => `<th>${escapeHtml(h)}</th>`)
      .join("")}</tr>`;

    const metaCols = sheet.metaCols || 2;
    detailTableBody.innerHTML = pageRows
      .map(
        (row) =>
          `<tr>${row
            .map(
              (cell, colIdx) =>
                `<td class="${colIdx < metaCols ? "nowrap-col" : "wrap-col"}">${escapeHtml(cell).replace(/\n/g, "<br>")}</td>`
            )
            .join("")}</tr>`
      )
      .join("");

    if (totalPages > 1) {
      paginationBar.classList.remove("hidden");
      pageInfo.textContent = `Trang ${currentPage} / ${totalPages}`;
      prevPageBtn.disabled = currentPage <= 1;
      nextPageBtn.disabled = currentPage >= totalPages;
    } else {
      paginationBar.classList.add("hidden");
    }
  }

  function renderCustomTab() {
    if (!currentResult) return;
    const sheet = currentResult.sheetsData.find((s) => s.name === CUSTOM_SHEET_NAME);
    if (!sheet) return;

    let rows = sheet.rows;
    const condColIdx = currentResult.hasTaskMap ? 3 : 2;
    if (currentResult.hasTaskMap && customTaskFilter) {
      rows = rows.filter((row) => String(row[0] ?? "") === customTaskFilter);
    }
    if (customConditionFilter) {
      rows = rows.filter((row) =>
        String(row[condColIdx] ?? "").startsWith(customConditionFilter)
      );
    }
    const query = customSearchInput.value.trim().toLowerCase();
    if (query) {
      rows = rows.filter((row) =>
        row.some((cell) => String(cell ?? "").toLowerCase().includes(query))
      );
    }

    const totalRaw = sheet.rows.length;
    const totalFiltered = rows.length;

    if (totalRaw === 0) {
      customMeta.textContent = "";
      customEmpty.textContent = "Không phát hiện lỗi nào ở 2 điều kiện Entry Completed & Approaching.";
      customEmpty.classList.remove("hidden");
      customTableWrap.classList.add("hidden");
      customPaginationBar.classList.add("hidden");
      return;
    }

    if (totalFiltered === 0) {
      customMeta.textContent = `0 / ${formatNumber(totalRaw)} dòng lỗi khớp với bộ lọc.`;
      customEmpty.textContent = "Không có dòng lỗi nào khớp với bộ lọc hiện tại.";
      customEmpty.classList.remove("hidden");
      customTableWrap.classList.add("hidden");
      customPaginationBar.classList.add("hidden");
      return;
    }

    customEmpty.classList.add("hidden");
    customTableWrap.classList.remove("hidden");

    const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
    if (customPage > totalPages) customPage = totalPages;
    if (customPage < 1) customPage = 1;

    const start = (customPage - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, totalFiltered);
    const pageRows = rows.slice(start, end);

    customMeta.textContent = `Đang hiển thị ${formatNumber(start + 1)}–${formatNumber(end)} trên tổng ${formatNumber(totalFiltered)} dòng (gốc: ${formatNumber(totalRaw)} lỗi).`;

    customTableHead.innerHTML = `<tr>${sheet.headers
      .map((h) => `<th>${escapeHtml(h)}</th>`)
      .join("")}</tr>`;

    const metaCols = sheet.metaCols || 2;
    customTableBody.innerHTML = pageRows
      .map(
        (row) =>
          `<tr>${row
            .map(
              (cell, colIdx) =>
                `<td class="${colIdx < metaCols ? "nowrap-col" : "wrap-col"}">${escapeHtml(cell).replace(/\n/g, "<br>")}</td>`
            )
            .join("")}</tr>`
      )
      .join("");

    if (totalPages > 1) {
      customPaginationBar.classList.remove("hidden");
      customPageInfo.textContent = `Trang ${customPage} / ${totalPages}`;
      customPrevPageBtn.disabled = customPage <= 1;
      customNextPageBtn.disabled = customPage >= totalPages;
    } else {
      customPaginationBar.classList.add("hidden");
    }
  }

  async function downloadExcelReport() {
    if (!currentResult) return;
    if (typeof window.ExcelJS === "undefined") {
      showError("Không tải được thư viện ExcelJS. Vui lòng kiểm tra kết nối mạng và tải lại trang.");
      return;
    }

    clearError();
    downloadBtn.disabled = true;
    const origLabel = downloadBtn.textContent;
    downloadBtn.textContent = "Đang tạo file Excel 19 sheet...";

    try {
      const workbook = new window.ExcelJS.Workbook();
      const borderStyle = {
        top: { style: "thin", color: { argb: "FFD9D9D9" } },
        left: { style: "thin", color: { argb: "FFD9D9D9" } },
        bottom: { style: "thin", color: { argb: "FFD9D9D9" } },
        right: { style: "thin", color: { argb: "FFD9D9D9" } },
      };

      for (const sheet of currentResult.sheetsData) {
        const ws = workbook.addWorksheet(sheet.name, {
          views: [{ showGridLines: true }],
        });

        const headerRow = ws.addRow(sheet.headers);
        headerRow.eachCell((cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF366092" },
          };
          cell.font = {
            name: "Calibri",
            size: 11,
            bold: true,
            color: { argb: "FFFFFFFF" },
          };
          cell.alignment = { horizontal: "center", vertical: "center" };
          cell.border = borderStyle;
        });

        const colMaxLens = sheet.headers.map((h) => String(h || "").length);
        const metaCols = sheet.metaCols || 2;

        for (const rowData of sheet.rows) {
          const row = ws.addRow(rowData);
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            cell.border = borderStyle;
            cell.alignment = {
              horizontal: colNumber > metaCols ? "left" : "center",
              vertical: "center",
              wrapText: colNumber > metaCols,
            };
            const len = String(cell.value ?? "").length;
            if (len > (colMaxLens[colNumber - 1] || 0)) {
              colMaxLens[colNumber - 1] = len;
            }
          });
        }

        colMaxLens.forEach((maxLen, idx) => {
          ws.getColumn(idx + 1).width = Math.min(Math.max(maxLen + 4, 15), 80);
        });
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vqa_error_report_${currentBaseName}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      showError(`Lỗi khi xuất file Excel: ${err.message}`);
    } finally {
      downloadBtn.disabled = false;
      downloadBtn.textContent = origLabel;
    }
  }

  // Event listeners
  uploadTxtBtn.addEventListener("click", () => txtFileInput.click());
  txtFileInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleTxtFile(e.target.files[0]);
    }
  });

  dropZone.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });
  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  downloadBtn.addEventListener("click", downloadExcelReport);

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  onlyErrorsToggle.addEventListener("change", renderSummaryTable);
  taskSearchInput.addEventListener("input", renderTaskSummaryTable);

  summaryTableBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open-sheet]");
    if (!btn) return;
    currentSheetIndex = Number(btn.dataset.openSheet);
    sheetSelect.value = String(currentSheetIndex);
    searchInput.value = "";
    currentPage = 1;
    renderDetailTable();
    switchTab("details");
  });

  taskSummaryTableBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-filter-task]");
    if (!btn) return;
    currentTaskFilter = btn.dataset.filterTask;
    taskFilterSelect.value = currentTaskFilter;
    // Tự chọn sheet đầu tiên có lỗi thuộc Task này
    if (currentResult) {
      const matchedIdx = currentResult.sheetsData.findIndex((s) =>
        s.rows.some((r) => String(r[0] ?? "") === currentTaskFilter)
      );
      if (matchedIdx !== -1) {
        currentSheetIndex = matchedIdx;
        sheetSelect.value = String(currentSheetIndex);
      }
    }
    searchInput.value = "";
    currentPage = 1;
    renderDetailTable();
    switchTab("details");
  });

  sheetSelect.addEventListener("change", () => {
    currentSheetIndex = Number(sheetSelect.value);
    currentPage = 1;
    renderDetailTable();
  });

  taskFilterSelect.addEventListener("change", () => {
    currentTaskFilter = taskFilterSelect.value;
    currentPage = 1;
    renderDetailTable();
  });

  searchInput.addEventListener("input", () => {
    currentPage = 1;
    renderDetailTable();
  });

  prevPageBtn.addEventListener("click", () => {
    currentPage -= 1;
    renderDetailTable();
  });

  nextPageBtn.addEventListener("click", () => {
    currentPage += 1;
    renderDetailTable();
  });

  customConditionFilterEl.addEventListener("change", () => {
    customConditionFilter = customConditionFilterEl.value;
    customPage = 1;
    renderCustomTab();
  });

  customTaskFilterSelect.addEventListener("change", () => {
    customTaskFilter = customTaskFilterSelect.value;
    customPage = 1;
    renderCustomTab();
  });

  customSearchInput.addEventListener("input", () => {
    customPage = 1;
    renderCustomTab();
  });

  customPrevPageBtn.addEventListener("click", () => {
    customPage -= 1;
    renderCustomTab();
  });

  customNextPageBtn.addEventListener("click", () => {
    customPage += 1;
    renderCustomTab();
  });

  // Tự động nạp file scene_task_map.txt ngay khi mở web
  loadDefaultTaskMap();
})();
