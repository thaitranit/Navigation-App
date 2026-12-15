(function () {
  "use strict";

  const PAGE_SIZE = 200;

  let currentResult = null;
  let currentBaseName = "";
  let currentSheetIndex = 0;
  let currentPage = 1;

  // DOM elements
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
  const tabDetails = document.getElementById("tabDetails");

  const onlyErrorsToggle = document.getElementById("onlyErrorsToggle");
  const summaryTableBody = document.getElementById("summaryTableBody");

  const sheetSelect = document.getElementById("sheetSelect");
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
    tabDetails.classList.toggle("hidden", tabName !== "details");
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
      // Cho trình duyệt kịp vẽ trạng thái loading trước khi parse JSON lớn
      setTimeout(() => {
        try {
          const content = JSON.parse(e.target.result);
          const result = window.VQAValidator.validateVqaContent(content);
          currentResult = result;
          renderResults();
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

  function renderResults() {
    if (!currentResult) return;

    const { totalItems, validCount, invalidCount, sheetsData } = currentResult;
    const totalErrorRows = sheetsData.reduce((acc, s) => acc + s.rows.length, 0);

    metricTotal.textContent = formatNumber(totalItems);
    metricValid.textContent = formatNumber(validCount);
    metricInvalid.textContent = formatNumber(invalidCount);
    metricErrors.textContent = formatNumber(totalErrorRows);

    downloadBtn.textContent = `Tải báo cáo Excel (vqa_error_report_${currentBaseName}.xlsx)`;

    // Populate sheet dropdown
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

    currentSheetIndex = firstErrorIdx;
    sheetSelect.value = String(currentSheetIndex);
    searchInput.value = "";
    currentPage = 1;

    renderSummaryTable();
    renderDetailTable();
    switchTab("summary");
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

  function getFilteredRows(sheet) {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) return sheet.rows;
    return sheet.rows.filter((row) =>
      row.some((cell) => String(cell ?? "").toLowerCase().includes(query))
    );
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
      detailMeta.textContent = `0 / ${formatNumber(totalRaw)} dòng lỗi khớp với từ khóa.`;
      detailEmpty.textContent = "Không có dòng lỗi nào khớp với bộ lọc hiện tại.";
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

    detailTableBody.innerHTML = pageRows
      .map(
        (row) =>
          `<tr>${row
            .map(
              (cell, colIdx) =>
                `<td class="${colIdx < 2 ? "nowrap-col" : "wrap-col"}">${escapeHtml(cell).replace(/\n/g, "<br>")}</td>`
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

        // Header row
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

        // Track column max lengths
        const colMaxLens = sheet.headers.map((h) => String(h || "").length);

        for (const rowData of sheet.rows) {
          const row = ws.addRow(rowData);
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            cell.border = borderStyle;
            cell.alignment = {
              horizontal: colNumber > 2 ? "left" : "center",
              vertical: "center",
              wrapText: colNumber > 2,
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

  sheetSelect.addEventListener("change", () => {
    currentSheetIndex = Number(sheetSelect.value);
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
})();
