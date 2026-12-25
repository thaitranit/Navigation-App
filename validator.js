// VQA Task 1 JSON Validation Engine (ver15)
// Works both in browser (window.VQAValidator) and JS CLI runtimes (globalThis.VQAValidator).

(function (root) {
  "use strict";

  function hasOwn(obj, key) {
    return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function getObj(obj, key, fallback) {
    if (obj && typeof obj === "object" && hasOwn(obj, key)) {
      return obj[key];
    }
    return fallback;
  }

  function pyStr(val) {
    if (val === null || val === undefined) return "None";
    if (val === true) return "True";
    if (val === false) return "False";
    return String(val);
  }

  function formatPyDict(obj) {
    const parts = Object.entries(obj).map(([k, v]) => {
      const valStr =
        v === null || v === undefined
          ? "None"
          : typeof v === "string"
            ? `'${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`
            : pyStr(v);
      return `'${k}': ${valStr}`;
    });
    return `{${parts.join(", ")}}`;
  }

  function isEmptyValue(val) {
    return (
      val === "" ||
      val === null ||
      val === undefined ||
      (Array.isArray(val) && val.length === 0)
    );
  }

  function parseAnswerString(ansStr) {
    if (typeof ansStr !== "string") {
      return {};
    }

    let trimmed = ansStr.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      trimmed = trimmed.slice(1, -1);
    }

    const result = {};
    const pairs = trimmed.split(", ");
    for (const pair of pairs) {
      const eqIdx = pair.indexOf("=");
      if (eqIdx !== -1) {
        const key = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        result[key] = val;
      }
    }
    return result;
  }

  function checkEmptyFieldsCustom(itemDict) {
    const emptyFields = [];

    const scene = getObj(itemDict, "scene", undefined);
    if (isEmptyValue(scene)) {
      emptyFields.push("scene");
    }

    const annots = getObj(itemDict, "annots", {}) || {};
    const answerRaw = getObj(annots, "answer", {}) || {};
    const ansValStr = getObj(answerRaw, "val", "");
    const ansDict = parseAnswerString(ansValStr);

    const validInfoStr = pyStr(getObj(ansDict, "valid_info", "")).trim().toLowerCase();

    const requiredAnswerKeys = [
      "valid_info",
      "status",
      "current_lane",
      "left_lane",
      "right_lane",
      "total_lane",
      "lti_current",
      "lti_identifiable",
    ];

    for (const key of requiredAnswerKeys) {
      const val = hasOwn(ansDict, key) ? ansDict[key] : undefined;
      if (validInfoStr === "false" && key === "lti_identifiable") {
        continue;
      }
      if (isEmptyValue(val) || val === "") {
        emptyFields.push(`answer.${key}`);
      }
    }

    return emptyFields;
  }

  function isNumericStr(val) {
    if (val === null || val === undefined) {
      return false;
    }
    return /^\d+$/.test(pyStr(val).trim());
  }

  function isKoreanText(text) {
    if (text === null || text === undefined || !text || !pyStr(text).trim()) {
      return false;
    }
    const textStr = pyStr(text);
    const hasHangul = /[\uac00-\ud7af\u3130-\u318f]/.test(textStr);
    const hasVietnameseChars =
      /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(
        textStr
      );
    // Ngoại lệ cho từ viết tắt "LTI" trước khi kiểm tra ký tự tiếng Anh / tiếng Việt không dấu (Latin)
    const textWithoutExceptions = textStr.replace(/(?<![a-zA-Z])LTI(?![a-zA-Z])/g, "");
    const hasLatinChars = /[a-zA-Z]/.test(textWithoutExceptions);
    return hasHangul && !hasVietnameseChars && !hasLatinChars;
  }

  function parseSceneTaskTxt(text) {
    const map = new Map();
    const taskSet = new Set();
    if (typeof text !== "string" || !text.trim()) {
      return { map, uniqueEntries: 0, uniqueTasks: 0 };
    }

    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || /^=+$/.test(line) || /^-+$/.test(line)) {
        continue;
      }

      let key = "";
      let task = "";

      if (line.includes("\t")) {
        const parts = line.split("\t");
        if (parts.length >= 3) {
          // Định dạng 3 cột: scene \t frame \t task
          const scene = parts[0].trim();
          const frame = parts[1].trim();
          task = parts[2].trim();
          if (scene && frame && task) {
            if (/^scene(\s*name)?$/i.test(scene) && /^frame$/i.test(frame)) continue;
            key = `${scene}_${frame}`;
          }
        } else if (parts.length === 2) {
          // Định dạng 2 cột: scene \t task (hoặc scene_frame \t task)
          const scene = parts[0].trim();
          task = parts[1].trim();
          if (scene && task) {
            if (/^scene(\s*name)?$/i.test(scene) && /^(task|pack)/i.test(task)) continue;
            key = scene;
          }
        }
      } else if (line.includes(" - ")) {
        const idx = line.indexOf(" - ");
        key = line.slice(0, idx).trim();
        task = line.slice(idx + 3).trim();
      } else if (line.includes(",")) {
        const parts = line.split(",").map((s) => s.trim());
        if (parts.length >= 3 && parts[0] && parts[1] && parts[2]) {
          if (/^scene(\s*name)?$/i.test(parts[0]) && /^frame$/i.test(parts[1])) continue;
          key = `${parts[0]}_${parts[1]}`;
          task = parts[2];
        } else if (parts.length === 2) {
          key = parts[0];
          task = parts[1];
        }
      } else {
        const parts = line.split(/\s+/);
        if (parts.length >= 3) {
          key = `${parts[0].trim()}_${parts[1].trim()}`;
          task = parts.slice(2).join(" ").trim();
        } else if (parts.length === 2) {
          key = parts[0].trim();
          task = parts[1].trim();
        }
      }

      if (!key || !task) continue;

      const existing = map.get(key);
      if (existing === undefined) {
        map.set(key, task);
      } else if (existing !== task && !existing.split(", ").includes(task)) {
        map.set(key, `${existing}, ${task}`);
      }
      taskSet.add(task);
    }

    return {
      map,
      uniqueEntries: map.size,
      uniqueTasks: taskSet.size,
    };
  }

  function resolveTaskName(sceneTaskMap, sceneName, frameVal) {
    if (!sceneTaskMap || typeof sceneTaskMap.get !== "function" || sceneTaskMap.size === 0) {
      return "";
    }
    const fullId = `${sceneName}_${pyStr(frameVal)}`;
    if (sceneTaskMap.has(fullId)) {
      return sceneTaskMap.get(fullId);
    }
    if (sceneTaskMap.has(sceneName)) {
      return sceneTaskMap.get(sceneName);
    }
    return "";
  }

  function validateVqaContent(content, sceneTaskMap) {
    let records;
    if (Array.isArray(content)) {
      records = content;
    } else if (content && typeof content === "object") {
      records = [content];
    } else {
      records = [];
    }

    const totalItems = records.length;
    let validCount = 0;

    // Sheet lỗi riêng dành cho các lỗi QC bổ sung
    const qcErrorRecords = [];

    // 18 danh sách lưu trữ lỗi ban đầu
    const emptyFieldRecords = [];
    const reasoningLangErrorRecords = [];
    const commentErrorRecords = [];
    const forbiddenTextRecords = [];
    const laneLogicErrorRecords = [];
    const partialLaneErrorRecords = [];
    const reasoningIndetErrorRecords = [];
    const ltiApproachingErrorRecords = [];
    const validInfoIndetErrorRecords = [];
    const entryCompletedErrorRecords = [];
    const approachingSubtypeErrorRecords = [];
    const partialProgressFieldsErrorRecords = [];
    const pocketFoundFieldsErrorRecords = [];
    const validInfoReasonErrorRecords = [];
    const partialDirectionLaneErrorRecords = [];
    const ltiCurrentIndetErrorRecords = [];
    const completedLaneErrorRecords = [];
    const validConflictErrorRecords = [];
    const entryApproachingCustomRecords = [];
    const ltiApproachLaneNumZeroRecords = [];

    const hasTaskMap = Boolean(sceneTaskMap && typeof sceneTaskMap.get === "function" && sceneTaskMap.size > 0);
    const taskErrorStats = new Map(); // taskName -> { errorRecords: number, errorRows: number }

    const MISSING_TASK_LABEL = "(Không có Task)";

    function addTaskErrorRow(taskName) {
      const key = taskName || MISSING_TASK_LABEL;
      if (!taskErrorStats.has(key)) {
        taskErrorStats.set(key, { errorRecords: 0, errorRows: 0 });
      }
      taskErrorStats.get(key).errorRows += 1;
    }

    for (let idx = 0; idx < records.length; idx++) {
      const record = records[idx] && typeof records[idx] === "object" ? records[idx] : {};
      let recordHasError = false;

      const rawScene = hasOwn(record, "scene") ? record.scene : `Index_${idx}`;
      const frameVal = hasOwn(record, "frame") ? record.frame : "unknown";
      const sceneName = `${pyStr(rawScene)}`;
      const sceneFullId = `${sceneName}_${pyStr(frameVal)}`;
      const taskName = resolveTaskName(sceneTaskMap, sceneName, frameVal);

      // 1. Kiểm tra trường rỗng
      const emptyKeys = checkEmptyFieldsCustom(record);
      if (emptyKeys.length > 0) {
        emptyFieldRecords.push([sceneName, frameVal, emptyKeys.join(", ")]);
        recordHasError = true;
      }

      const annots = getObj(record, "annots", {}) || {};
      const rawReasoning = hasOwn(annots, "reasoning") ? annots.reasoning : null;
      const reasoningVal = rawReasoning !== null && rawReasoning !== undefined ? pyStr(rawReasoning).trim() : "";

      // Lấy giá trị valid.val ở cấp ngoài
      const validBlock = getObj(annots, "valid", {}) || {};
      const validValExternal = pyStr(getObj(validBlock, "val", "")).trim().toLowerCase();

      const answerRaw = getObj(annots, "answer", {}) || {};
      let commentVal = pyStr(getObj(answerRaw, "comment", "")).trim();

      const ansStr = getObj(answerRaw, "val", "");
      const ansDict = parseAnswerString(ansStr);

      if (!commentVal && hasOwn(ansDict, "comment")) {
        commentVal = pyStr(getObj(ansDict, "comment", "")).trim();
      }

      const validInfoStr = pyStr(getObj(ansDict, "valid_info", "")).trim().toLowerCase();
      const validInfoReasonVal = pyStr(getObj(ansDict, "valid_info_reason", "")).trim();
      const candidateReasonVal = pyStr(getObj(ansDict, "candidate_reason", "")).trim().toLowerCase();
      const statusStr = pyStr(getObj(ansDict, "status", "")).trim().toLowerCase();
      const ltiIdentStr = pyStr(getObj(ansDict, "lti_identifiable", "")).trim().toLowerCase();
      const ltiProgressStr = pyStr(getObj(ansDict, "lti_progress", "")).trim().toLowerCase();
      const subTypeVal = pyStr(getObj(ansDict, "sub_type", "")).trim().toLowerCase();
      const laneCountMatchVal = pyStr(getObj(ansDict, "lane_count_match", "")).trim().toLowerCase();
      const imageDirectionVal = pyStr(getObj(ansDict, "image_direction", "")).trim().toLowerCase();
      const partialDirectionVal = pyStr(getObj(ansDict, "partial_direction", "")).trim().toLowerCase();
      const ltiApproachDirectionVal = pyStr(getObj(ansDict, "lti_approach_direction", "")).trim().toLowerCase();
      const ltiCurrentValStr = pyStr(getObj(ansDict, "lti_current", "")).trim().toLowerCase();
      const reasoningKoText = pyStr(getObj(ansDict, "reasoning_ko", "")).trim();

      const currentLaneVal = pyStr(getObj(ansDict, "current_lane", "")).trim();
      const ltiCurrentVal = pyStr(getObj(ansDict, "lti_current", "")).trim();
      const totalLaneVal = pyStr(getObj(ansDict, "total_lane", "")).trim();
      const ltiTotalVal = pyStr(getObj(ansDict, "lti_total", "")).trim();
      const leftLaneVal = pyStr(getObj(ansDict, "left_lane", "")).trim().toLowerCase();
      const rightLaneVal = pyStr(getObj(ansDict, "right_lane", "")).trim().toLowerCase();

      // 2. Điều kiện: Trường 'annots.reasoning' không được rỗng & phải là tiếng Hàn; 'reasoning_ko' (nếu có) cũng phải là tiếng Hàn
      //    + Khi status=true, lti_identifiable=true, sub_type in (right_only, left_only_left_right, lane_same):
      //      số làn ở 'LTI상 차로는 <N>차로' trong reasoning phải khớp với lti_current
      const langErrors = [];
      if (reasoningVal === "") {
        langErrors.push("[annots.reasoning] Empty or missing");
      } else if (!isKoreanText(reasoningVal)) {
        langErrors.push(`[annots.reasoning] ${reasoningVal}`);
      }

      if (reasoningKoText !== "" && !isKoreanText(reasoningKoText)) {
        langErrors.push(`[answer.reasoning_ko] ${reasoningKoText}`);
      }

      if (
        statusStr === "true" &&
        ltiIdentStr === "true" &&
        (subTypeVal === "right_only" ||
          subTypeVal === "left_only_left_right" ||
          subTypeVal === "lane_same")
      ) {
        const ltiLaneRegex = /LTI\s*상?\s*(?:차로는\s*)?(?:차로\s*없음\s*\((\d+)\)|(\d+)\s*차로)/g;
        if (reasoningVal !== "") {
          const matchesR = [...reasoningVal.matchAll(ltiLaneRegex)];
          const lastR = matchesR.length > 0 ? matchesR[matchesR.length - 1] : null;
          const extractedR = lastR ? lastR[1] || lastR[2] || "" : "";
          if (!extractedR) {
            langErrors.push(
              `[annots.reasoning] LTI lane not found (expected lti_current=${ltiCurrentVal}): ${reasoningVal}`
            );
          } else if (extractedR !== ltiCurrentVal) {
            langErrors.push(
              `[annots.reasoning] lti_current (${ltiCurrentVal}) != LTI lane in reasoning (${extractedR}): ${reasoningVal}`
            );
          }
        }
      }

      if (laneCountMatchVal === "pocket_found" && reasoningVal !== "" && !reasoningVal.includes("가")) {
        langErrors.push(
          `[annots.reasoning] lane_count_match is 'pocket_found' but missing '가': ${reasoningVal}`
        );
      }

      if (langErrors.length > 0) {
        reasoningLangErrorRecords.push([sceneName, frameVal, langErrors.join(" | ")]);
        recordHasError = true;
      }

      // 3. Điều kiện comment: Chỉ khi valid_info là 'false' mới được có dữ liệu
      if (commentVal !== "") {
        if (validInfoStr !== "false") {
          commentErrorRecords.push([sceneName, frameVal, validInfoStr, commentVal]);
          recordHasError = true;
        }
      }

      // 4. Kiểm tra từ cấm '접근 중' trong reasoning_ko
      if (/접근\s*중/.test(reasoningKoText)) {
        forbiddenTextRecords.push([sceneName, frameVal, reasoningKoText]);
        recordHasError = true;
      }

      // 5. Điều kiện làn đường cũ: valid_info=true, status=true, lti_identifiable=false -> lane không được indeterminable
      if (validInfoStr === "true" && statusStr === "true" && ltiIdentStr === "false") {
        const lanes = ["current_lane", "left_lane", "right_lane", "total_lane"];
        const invalidLanes = [];
        for (const lKey of lanes) {
          const lVal = hasOwn(ansDict, lKey) ? ansDict[lKey] : null;
          if (!isNumericStr(lVal)) {
            invalidLanes.push(`${lKey}: '${pyStr(lVal)}'`);
          }
        }
        if (invalidLanes.length > 0) {
          laneLogicErrorRecords.push([sceneName, frameVal, invalidLanes.join(", ")]);
          recordHasError = true;
        }
      }

      // 6. Điều kiện trạng thái status == "partial" nhưng tất cả các lane đều là số -> Lỗi
      if (statusStr === "partial") {
        const lanes = ["current_lane", "left_lane", "right_lane", "total_lane"];
        let allNumeric = true;
        const laneValsFound = {};
        for (const lKey of lanes) {
          const lVal = hasOwn(ansDict, lKey) ? ansDict[lKey] : null;
          laneValsFound[lKey] = lVal;
          if (!isNumericStr(lVal)) {
            allNumeric = false;
            break;
          }
        }
        if (allNumeric) {
          partialLaneErrorRecords.push([sceneName, frameVal, formatPyDict(laneValsFound)]);
          recordHasError = true;
        }
      }

      // 7. Kiểm tra reasoning_ko chứa indeterminable khi status=true, lti_identifiable=false, sub_type=(only_lane_same/not_same)
      if (statusStr === "true" && ltiIdentStr === "false") {
        if (subTypeVal === "only_lane_same" || subTypeVal === "not_same") {
          if (reasoningKoText.toLowerCase().includes("indeterminable")) {
            reasoningIndetErrorRecords.push([sceneName, frameVal, subTypeVal, reasoningKoText]);
            recordHasError = true;
          }
        }
      }

      // 8. Điều kiện tiếp cận LTI
      if (ltiProgressStr === "approaching" && subTypeVal === "lane_same") {
        const mismatches = [];
        if (currentLaneVal !== ltiCurrentVal) {
          mismatches.push(`current_lane (${currentLaneVal}) != lti_current (${ltiCurrentVal})`);
        }
        if (totalLaneVal !== ltiTotalVal) {
          mismatches.push(`total_lane (${totalLaneVal}) != lti_total (${ltiTotalVal})`);
        }
        if (mismatches.length > 0) {
          ltiApproachingErrorRecords.push([
            sceneName,
            frameVal,
            `sub_type is 'lane_same' but ${mismatches.join(", ")}`,
          ]);
          recordHasError = true;
        }
      } else if (statusStr === "true" && ltiIdentStr === "true" && ltiProgressStr === "approaching") {
        if (validInfoReasonVal === "") {
          const targetKeys =
            ltiApproachDirectionVal === "both"
              ? [
                  "sub_type",
                  "lti_approach_direction",
                  "lti_approach_lane_type_left",
                  "lti_approach_lane_type_right",
                  "lti_approach_change_left",
                  "lti_approach_change_right",
                  "lti_approach_lane_number_left",
                  "lti_approach_lane_number_right",
                ]
              : [
                  "sub_type",
                  "lti_approach_lane_type",
                  "lti_approach_direction",
                  "lti_approach_lane_number",
                  "lti_approach_change",
                ];

          const emptyApproachFields = [];
          for (const tKey of targetKeys) {
            const val = pyStr(getObj(ansDict, tKey, "")).trim();
            if (val === "") {
              emptyApproachFields.push(tKey);
            }
          }

          if (emptyApproachFields.length > 0) {
            ltiApproachingErrorRecords.push([sceneName, frameVal, emptyApproachFields.join(", ")]);
            recordHasError = true;
          }
        }
      }

      // 9. Điều kiện valid_info : false thì các trường cấm không được là indeterminable
      if (validInfoStr === "false") {
        const targetFieldsToCheck = [
          "disappeared_lane",
          "status",
          "current_lane",
          "left_lane",
          "right_lane",
          "total_lane",
          "lti_identifiable",
        ];
        const violatedFields = [];
        for (const field of targetFieldsToCheck) {
          const fieldVal = pyStr(getObj(ansDict, field, "")).trim().toLowerCase();
          if (fieldVal === "indeterminable") {
            violatedFields.push(`${field}: 'indeterminable'`);
          }
        }
        if (violatedFields.length > 0) {
          validInfoIndetErrorRecords.push([sceneName, frameVal, violatedFields.join(", ")]);
          recordHasError = true;
        }
      }

      // 10. Điều kiện lti_progress = entry_completed thì current_lane == lti_current và total_lane == lti_total
      if (ltiProgressStr === "entry_completed") {
        const mismatches = [];
        if (currentLaneVal !== ltiCurrentVal) {
          mismatches.push(`current_lane (${currentLaneVal}) != lti_current (${ltiCurrentVal})`);
        }
        if (totalLaneVal !== ltiTotalVal) {
          mismatches.push(`total_lane (${totalLaneVal}) != lti_total (${ltiTotalVal})`);
        }
        if (mismatches.length > 0) {
          entryCompletedErrorRecords.push([sceneName, frameVal, mismatches.join(", ")]);
          recordHasError = true;
        }
      }

      // 11. Điều kiện Approaching SubType Logic
      if (ltiProgressStr === "approaching") {
        const violations = [];
        if (subTypeVal === "left_only_left_right" || subTypeVal === "right_only") {
          if (subTypeVal === "left_only_left_right") {
            if (currentLaneVal === ltiCurrentVal) {
              violations.push(
                `sub_type is 'left_only_left_right' but current_lane (${currentLaneVal}) == lti_current (${ltiCurrentVal})`
              );
            }
          } else if (subTypeVal === "right_only") {
            if (currentLaneVal !== ltiCurrentVal) {
              violations.push(
                `sub_type is 'right_only' but current_lane (${currentLaneVal}) != lti_current (${ltiCurrentVal})`
              );
            }
          }

          const requiredSubtypeFields =
            ltiApproachDirectionVal === "both"
              ? [
                  "lti_approach_direction",
                  "lti_approach_lane_type_left",
                  "lti_approach_lane_type_right",
                  "lti_approach_change_left",
                  "lti_approach_change_right",
                  "lti_approach_lane_number_left",
                  "lti_approach_lane_number_right",
                ]
              : [
                  "lti_approach_lane_type",
                  "lti_approach_direction",
                  "lti_approach_change",
                  "lti_approach_lane_number",
                ];

          const missingSubtypeFields = requiredSubtypeFields.filter(
            (f) => pyStr(getObj(ansDict, f, "")).trim() === ""
          );
          if (missingSubtypeFields.length > 0) {
            violations.push(
              `sub_type is '${subTypeVal}' but missing fields: ${missingSubtypeFields.join(", ")}`
            );
          }
        }

        if (violations.length > 0) {
          approachingSubtypeErrorRecords.push([sceneName, frameVal, violations.join(" | ")]);
          recordHasError = true;
        }
      }

      // 12. Điều kiện status = partial và lti_progress = partial thì các trường cấu phần không được trống
      if (statusStr === "partial" && ltiProgressStr === "partial") {
        const checkFields = [
          "partial_reason",
          "image_lane_type",
          "image_direction",
          "image_lane_number",
          "image_change",
        ];
        const missingFields = checkFields.filter(
          (f) => pyStr(getObj(ansDict, f, "")).trim() === ""
        );
        if (missingFields.length > 0) {
          partialProgressFieldsErrorRecords.push([sceneName, frameVal, missingFields.join(", ")]);
          recordHasError = true;
        }
      }

      // 13. Điều kiện status = true và lti_identifiable = false và lane_count_match = pocket_found thì image các trường không được trống
      if (
        statusStr === "true" &&
        ltiIdentStr === "false" &&
        laneCountMatchVal === "pocket_found"
      ) {
        const checkFields = [
          "image_lane_type",
          "image_direction",
          "image_lane_number",
          "image_change",
        ];
        const missingFields = checkFields.filter(
          (f) => pyStr(getObj(ansDict, f, "")).trim() === ""
        );
        if (missingFields.length > 0) {
          pocketFoundFieldsErrorRecords.push([sceneName, frameVal, missingFields.join(", ")]);
          recordHasError = true;
        }
      }

      // 14. Điều kiện valid_info = false thì valid_info_reason không được trống
      if (validInfoStr === "false") {
        if (validInfoReasonVal === "") {
          validInfoReasonErrorRecords.push([
            sceneName,
            frameVal,
            "valid_info is false but valid_info_reason is empty",
          ]);
          recordHasError = true;
        }
      }

      // 15. Điều kiện status = partial thì kiểm tra image_direction và các hướng lane tương ứng
      if (statusStr === "partial") {
        if (imageDirectionVal.includes("left")) {
          if (leftLaneVal !== "indeterminable" || !isNumericStr(rightLaneVal)) {
            partialDirectionLaneErrorRecords.push([
              sceneName,
              frameVal,
              `image_direction is '${imageDirectionVal}' but left_lane ('${leftLaneVal}') != 'indeterminable' or right_lane ('${rightLaneVal}') is not a number`,
            ]);
            recordHasError = true;
          }
        } else if (imageDirectionVal.includes("right")) {
          if (rightLaneVal !== "indeterminable" || !isNumericStr(leftLaneVal)) {
            partialDirectionLaneErrorRecords.push([
              sceneName,
              frameVal,
              `image_direction is '${imageDirectionVal}' but right_lane ('${rightLaneVal}') != 'indeterminable' or left_lane ('${leftLaneVal}') is not a number`,
            ]);
            recordHasError = true;
          }
        }

        if (ltiIdentStr === "false") {
          if (rightLaneVal === "indeterminable" && partialDirectionVal.includes("left")) {
            partialDirectionLaneErrorRecords.push([
              sceneName,
              frameVal,
              `lti_identifiable is 'false' and right_lane is '${rightLaneVal}' but partial_direction is '${partialDirectionVal}'`,
            ]);
            recordHasError = true;
          } else if (leftLaneVal === "indeterminable" && partialDirectionVal.includes("right")) {
            partialDirectionLaneErrorRecords.push([
              sceneName,
              frameVal,
              `lti_identifiable is 'false' and left_lane is '${leftLaneVal}' but partial_direction is '${partialDirectionVal}'`,
            ]);
            recordHasError = true;
          }
        } else if (ltiIdentStr === "partial") {
          if (leftLaneVal === "indeterminable" && ltiApproachDirectionVal.includes("left")) {
            partialDirectionLaneErrorRecords.push([
              sceneName,
              frameVal,
              `lti_identifiable is 'partial' and left_lane is '${leftLaneVal}' but lti_approach_direction is '${ltiApproachDirectionVal}'`,
            ]);
            recordHasError = true;
          } else if (rightLaneVal === "indeterminable" && ltiApproachDirectionVal.includes("right")) {
            partialDirectionLaneErrorRecords.push([
              sceneName,
              frameVal,
              `lti_identifiable is 'partial' and right_lane is '${rightLaneVal}' but lti_approach_direction is '${ltiApproachDirectionVal}'`,
            ]);
            recordHasError = true;
          }
        }
      }

      // 16. Điều kiện lti_current = indeterminable
      if (ltiCurrentValStr === "indeterminable") {
        ltiCurrentIndetErrorRecords.push([sceneName, frameVal, "lti_current is 'indeterminable'"]);
        recordHasError = true;
      }

      // 17. Điều kiện lti_progress = completed (bỏ qua khi lane_count_match là 'not_same')
      if (ltiProgressStr === "completed" && laneCountMatchVal !== "not_same") {
        const mismatches = [];
        if (currentLaneVal !== ltiCurrentVal) {
          mismatches.push(`current_lane (${currentLaneVal}) != lti_current (${ltiCurrentVal})`);
        }
        if (laneCountMatchVal === "same" && totalLaneVal !== ltiTotalVal) {
          mismatches.push(`total_lane (${totalLaneVal}) != lti_total (${ltiTotalVal})`);
        }
        if (mismatches.length > 0) {
          completedLaneErrorRecords.push([sceneName, frameVal, mismatches.join(", ")]);
          recordHasError = true;
        }
      }

      // 18. Điều kiện giá trị của valid.val (valid_val_external) và valid_info không được cùng là false
      if (validValExternal === "false" && validInfoStr === "false") {
        validConflictErrorRecords.push([
          sceneName,
          frameVal,
          `valid.val is '${validValExternal}' and valid_info is '${validInfoStr}'`,
        ]);
        recordHasError = true;
      }

      // 19. Tab riêng: Entry & Approaching Logic (bỏ qua nếu valid.val == false)
      // - lti_progress = completed và lti_identifiable = true: current_lane == lti_current, left_lane + right_lane + 1 == total_lane, total_lane == lti_total
      // - lti_progress = approaching, status = true, lti_identifiable = true, sub_type in (right_only, left_only_left_right): total_lane != lti_total
      if (validValExternal !== "false") {
        if (ltiProgressStr === "completed" && ltiIdentStr === "true") {
          const entryViolations = [];
          if (currentLaneVal !== ltiCurrentVal) {
            entryViolations.push(`current_lane (${currentLaneVal}) != lti_current (${ltiCurrentVal})`);
          }
          if (isNumericStr(leftLaneVal) && isNumericStr(rightLaneVal) && isNumericStr(totalLaneVal)) {
            const sumLane = parseInt(leftLaneVal, 10) + parseInt(rightLaneVal, 10) + 1;
            const totLane = parseInt(totalLaneVal, 10);
            if (sumLane !== totLane) {
              entryViolations.push(
                `left_lane (${leftLaneVal}) + right_lane (${rightLaneVal}) + 1 = ${sumLane} != total_lane (${totalLaneVal})`
              );
            }
          } else {
            entryViolations.push(
              `left_lane (${leftLaneVal}) + right_lane (${rightLaneVal}) + 1 != total_lane (${totalLaneVal}) [non-numeric]`
            );
          }
          if (totalLaneVal !== ltiTotalVal) {
            entryViolations.push(`total_lane (${totalLaneVal}) != lti_total (${ltiTotalVal})`);
          }
          if (entryViolations.length > 0) {
            entryApproachingCustomRecords.push([
              sceneName,
              frameVal,
              "completed",
              entryViolations.join(" | "),
            ]);
            recordHasError = true;
          }
        }

        if (
          ltiProgressStr === "approaching" &&
          statusStr === "true" &&
          ltiIdentStr === "true" &&
          (subTypeVal === "right_only" || subTypeVal === "left_only_left_right")
        ) {
          if (totalLaneVal !== "" && totalLaneVal === ltiTotalVal) {
            entryApproachingCustomRecords.push([
              sceneName,
              frameVal,
              `approaching (${subTypeVal})`,
              `total_lane (${totalLaneVal}) == lti_total (${ltiTotalVal})`,
            ]);
            recordHasError = true;
          }
        }
      }

      // 20. Điều kiện lti_approach_lane_number = 0 -> Báo lỗi ra sheet mới (bỏ qua nếu valid.val == false)
      const ltiApproachLaneNumberVal = pyStr(getObj(ansDict, "lti_approach_lane_number", "")).trim();
      if (validValExternal !== "false" && ltiApproachLaneNumberVal === "0") {
        ltiApproachLaneNumZeroRecords.push([
          sceneName,
          frameVal,
          "lti_approach_lane_number is '0'",
        ]);
        recordHasError = true;
      }

      // -------------------------------------------------------------
      // KIỂM TRA RIÊNG CHO CÁC LỖI TỪ FILE EXCEL QC (GOM VÀO 1 SHEET RIÊNG)
      // -------------------------------------------------------------
      const sceneQcErrors = [];

      // [QC-1] VAL_KO_INDETERMINABLE_ERROR
      const rCheck = reasoningVal || reasoningKoText;
      if (rCheck.toLowerCase().includes("indeterminable")) {
        const msg = `answer.val_ko에 indeterminable이라는 단어가 포함되어 있습니다. 현재 값: ${rCheck}`;
        sceneQcErrors.push(["VAL_KO_INDETERMINABLE_ERROR", msg]);
        recordHasError = true;
      }

      // [QC-2] LTI_CURRENT_LANE_MISMATCH
      if (rCheck.includes("진입한 상태")) {
        const targetReasoning = reasoningVal.includes("진입한 상태") ? reasoningVal : reasoningKoText;
        const mLti = [...targetReasoning.matchAll(/LTI\s*상?\s*차로는\s*(\d+)차로/g)].map(
          (m) => m[1]
        );
        const valKoLti = mLti.length > 0 ? mLti[mLti.length - 1] : ltiCurrentVal;
        if (isNumericStr(currentLaneVal) && isNumericStr(valKoLti)) {
          if (parseInt(currentLaneVal, 10) !== parseInt(valKoLti, 10)) {
            const msg = `'진입한 상태' 문장에서 current_lane은 ${currentLaneVal}이지만 val_ko의 마지막 LTI상 차로는 ${valKoLti}차로입니다.`;
            sceneQcErrors.push(["LTI_CURRENT_LANE_MISMATCH", msg]);
            recordHasError = true;
          }
        }
      }

      // [QC-3] SUBTYPE_MISSING
      if ((/접근\s*중/.test(reasoningVal) || /접근\s*중/.test(reasoningKoText)) && !subTypeVal) {
        const msg =
          "answer.val_ko에 '접근 중'이 포함되어 있습니다. subtype 입력 여부를 확인해야 합니다.";
        sceneQcErrors.push(["SUBTYPE_MISSING", msg]);
        recordHasError = true;
      }

      // [QC-4] STATUS_VALUE_ERROR
      if (
        statusStr === "indeterminable" &&
        isNumericStr(currentLaneVal) &&
        candidateReasonVal === "intersection"
      ) {
        const msg = `status 값이 true/false/partial 중 하나가 아닙니다. 현재 값: ${statusStr}`;
        sceneQcErrors.push(["STATUS_VALUE_ERROR", msg]);
        recordHasError = true;
      }

      // [QC-5] LTI_ENTERING_LANE_MISMATCH
      const isEntering =
        (ltiProgressStr === "approaching" ||
          reasoningVal.includes("진입 중") ||
          reasoningKoText.includes("진입 중")) &&
        !reasoningVal.includes("진입한 상태") &&
        !reasoningKoText.includes("진입한 상태");

      if (
        isEntering &&
        ltiIdentStr === "true" &&
        isNumericStr(currentLaneVal) &&
        isNumericStr(ltiCurrentVal)
      ) {
        const directionVal = ltiApproachDirectionVal;
        const chgVal = pyStr(getObj(ansDict, "lti_approach_change", "")).trim().toLowerCase();
        const chgRVal = pyStr(getObj(ansDict, "lti_approach_change_right", ""))
          .trim()
          .toLowerCase();

        const isQcTarget =
          (directionVal.includes("left") && chgVal === "creation") ||
          (directionVal === "both" && chgRVal === "creation");

        if (isQcTarget) {
          let leftCreated = 0;
          if (directionVal === "both") {
            const numLeftStr = pyStr(getObj(ansDict, "lti_approach_lane_number_left", "")).trim();
            if (/^\d+$/.test(numLeftStr)) {
              leftCreated = parseInt(numLeftStr, 10);
            }
          } else if (directionVal.includes("left")) {
            const numLeftStr = pyStr(getObj(ansDict, "lti_approach_lane_number", "")).trim();
            if (/^\d+$/.test(numLeftStr)) {
              leftCreated = parseInt(numLeftStr, 10);
            }
          }

          const expectedLti = parseInt(currentLaneVal, 10) + leftCreated;
          const actualLti = parseInt(ltiCurrentVal, 10);
          if (expectedLti !== actualLti) {
            const msg = `자차가 해당 구간에 진입 중일 때 LTI 차로 번호가 잘못되었습니다. current_lane=${currentLaneVal}, 왼쪽 생성 차로=${leftCreated}개, 예상 LTI 차로=${expectedLti}차로, 실제 LTI 차로=${actualLti}차로입니다. 오른쪽 차로 변화는 계산에 포함하지 않습니다.`;
            sceneQcErrors.push(["LTI_ENTERING_LANE_MISMATCH", msg]);
            recordHasError = true;
          }
        }
      }

      if (sceneQcErrors.length > 0) {
        const errTypes = sceneQcErrors.map((e) => e[0]).join("\n");
        const errMsgs = sceneQcErrors.map((e) => e[1]).join("\n");
        qcErrorRecords.push([sceneFullId, errTypes, errMsgs]);
      }

      if (!recordHasError) {
        validCount += 1;
      } else if (hasTaskMap) {
        const key = taskName || MISSING_TASK_LABEL;
        if (!taskErrorStats.has(key)) {
          taskErrorStats.set(key, { errorRecords: 0, errorRows: 0 });
        }
        taskErrorStats.get(key).errorRecords += 1;
      }
    }

    // Nếu có danh sách Task, gắn cột Task vào đầu mỗi dòng lỗi và thống kê theo Task
    function attachTaskColumn(headers, rows, isQcSheet) {
      if (!hasTaskMap) {
        return { headers, rows, metaCols: isQcSheet ? 1 : 2 };
      }
      const nextHeaders = ["Task", ...headers];
      const nextRows = rows.map((row) => {
        let tName = "";
        if (isQcSheet) {
          const fullId = pyStr(row[0]);
          if (sceneTaskMap.has(fullId)) {
            tName = sceneTaskMap.get(fullId);
          } else {
            const lastUnderscore = fullId.lastIndexOf("_");
            const scenePart = lastUnderscore > 0 ? fullId.slice(0, lastUnderscore) : fullId;
            tName = sceneTaskMap.get(scenePart) || "";
          }
        } else {
          tName = resolveTaskName(sceneTaskMap, pyStr(row[0]), row[1]);
        }
        addTaskErrorRow(tName);
        return [tName || MISSING_TASK_LABEL, ...row];
      });
      return { headers: nextHeaders, rows: nextRows, metaCols: isQcSheet ? 2 : 3 };
    }

    const rawSheets = [
      {
        name: "검수결과_QC",
        headers: ["Scene명", "오류 유형", "오류 내용"],
        rows: qcErrorRecords,
        isQc: true,
      },
      {
        name: "Missing Fields",
        headers: ["Scene", "Frame", "Missing Keys"],
        rows: emptyFieldRecords,
      },
      {
        name: "Reasoning Language Error",
        headers: ["Scene", "Frame", "Reasoning Text"],
        rows: reasoningLangErrorRecords,
      },
      {
        name: "Comment Error",
        headers: ["Scene", "Frame", "Valid Info", "Comment Value"],
        rows: commentErrorRecords,
      },
      {
        name: "Forbidden Text",
        headers: ["Scene", "Frame", "Reasoning KR Text"],
        rows: forbiddenTextRecords,
      },
      {
        name: "Lane Logic Error",
        headers: ["Scene", "Frame", "Violation Details"],
        rows: laneLogicErrorRecords,
      },
      {
        name: "Partial Lane Error",
        headers: ["Scene", "Frame", "Lane Values"],
        rows: partialLaneErrorRecords,
      },
      {
        name: "Reasoning Indeterminable",
        headers: ["Scene", "Frame", "Sub Type", "Reasoning KR Text"],
        rows: reasoningIndetErrorRecords,
      },
      {
        name: "LTI Approaching Error",
        headers: ["Scene", "Frame", "Missing Approach Fields"],
        rows: ltiApproachingErrorRecords,
      },
      {
        name: "ValidInfo Indeterminable",
        headers: ["Scene", "Frame", "Indeterminable Fields"],
        rows: validInfoIndetErrorRecords,
      },
      {
        name: "Entry Completed Error",
        headers: ["Scene", "Frame", "Mismatch Details"],
        rows: entryCompletedErrorRecords,
      },
      {
        name: "Approaching SubType Logic",
        headers: ["Scene", "Frame", "Violation Description"],
        rows: approachingSubtypeErrorRecords,
      },
      {
        name: "Partial Progress Fields",
        headers: ["Scene", "Frame", "Missing Fields"],
        rows: partialProgressFieldsErrorRecords,
      },
      {
        name: "Pocket Found Fields Error",
        headers: ["Scene", "Frame", "Missing Image Fields"],
        rows: pocketFoundFieldsErrorRecords,
      },
      {
        name: "ValidInfo Reason Error",
        headers: ["Scene", "Frame", "Error Details"],
        rows: validInfoReasonErrorRecords,
      },
      {
        name: "Partial Direction Lane Logic",
        headers: ["Scene", "Frame", "Violation Details"],
        rows: partialDirectionLaneErrorRecords,
      },
      {
        name: "LTI Current Indeterminable",
        headers: ["Scene", "Frame", "Error Details"],
        rows: ltiCurrentIndetErrorRecords,
      },
      {
        name: "Completed Lane Error",
        headers: ["Scene", "Frame", "Mismatch Details"],
        rows: completedLaneErrorRecords,
      },
      {
        name: "Valid Conflict Error",
        headers: ["Scene", "Frame", "Conflict Details"],
        rows: validConflictErrorRecords,
      },
      {
        name: "Entry & Approaching Logic",
        headers: ["Scene", "Frame", "Condition", "Violation Details"],
        rows: entryApproachingCustomRecords,
      },
      {
        name: "LTI Approach Lane Number 0",
        headers: ["Scene", "Frame", "Error Details"],
        rows: ltiApproachLaneNumZeroRecords,
      },
    ];

    const sheetsData = rawSheets.map((s) => {
      const mapped = attachTaskColumn(s.headers, s.rows, Boolean(s.isQc));
      return {
        name: s.name,
        headers: mapped.headers,
        rows: mapped.rows,
        metaCols: mapped.metaCols,
      };
    });

    const taskSummary = Array.from(taskErrorStats.entries())
      .map(([task, stat]) => ({
        task,
        errorRecords: stat.errorRecords,
        errorRows: stat.errorRows,
      }))
      .sort((a, b) => b.errorRows - a.errorRows || a.task.localeCompare(b.task));

    return {
      totalItems,
      validCount,
      invalidCount: totalItems - validCount,
      hasTaskMap,
      taskSummary,
      sheetsData,
    };
  }

  root.VQAValidator = {
    parseAnswerString,
    checkEmptyFieldsCustom,
    isNumericStr,
    isKoreanText,
    parseSceneTaskTxt,
    resolveTaskName,
    validateVqaContent,
  };
})(typeof window !== "undefined" ? window : globalThis);
