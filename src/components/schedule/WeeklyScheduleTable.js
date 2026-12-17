"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { PERMISSIONS } from "@/constants";
import { getLogoUrl, getClassBadgeStyle } from "@/lib/utils";
import { schedulesService } from "@/services/schedules.service";
import { Lock } from "lucide-react";
import AILessonSuggest from "@/components/schedule/AILessonSuggest";
import CopyClassDataModal from "@/components/schedule/CopyClassDataModal";

const isBlank = (value) => !value || String(value).trim() === "";

const isHomeworkExemptSubject = (subject) => {
  const name =
    typeof subject === "object" ? subject?.name || "" : String(subject || "");
  return /بدنية|رياضة|حياتية/.test(name.trim());
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export default function WeeklyScheduleTable({
  week,
  schedules = [],
  settings,
  selectedClass = "",
  onSelectClass,
  onEditCell,
  onSaveCell,
  onBulkSave,
  onShareClass,
  readOnly = false,
  enableInlineEdit = true,
}) {
  const { user, hasPermission, isAdmin } = useAuth();
  const toast = useToast();

  const [mobileLayout, setMobileLayout] = useState("cards"); // "cards" | "table"
  const [selectedMobileDay, setSelectedMobileDay] = useState("__all__"); // "__all__" = show all days
  const [expandedDays, setExpandedDays] = useState(new Set()); // days that are expanded/open (collapsed by default)

  const toggleDayExpand = (day) =>
    setExpandedDays((prev) => {
      const next = new Set(prev);
      next.has(day) ? next.delete(day) : next.add(day);
      return next;
    });

  // Local state for inline editable cell values: { [scheduleId]: { lessonTitle, homework, activities, notes } }
  const [localEdits, setLocalEdits] = useState({});
  const [savingRowId, setSavingRowId] = useState(null);
  const [savedRowSuccess, setSavedRowSuccess] = useState({});
  const [bulkSaving, setBulkSaving] = useState(false);
  const [copyModalCell, setCopyModalCell] = useState(null);
  const autoSaveTimers = useRef({});
  const [isInputFocused, setIsInputFocused] = useState(false);
  const isSuperAdmin = isAdmin();
  const canEditAny = isSuperAdmin || hasPermission(PERMISSIONS.SCHEDULES_EDIT);
  const canEditGranular =
    hasPermission(PERMISSIONS.SCHEDULES_EDIT_TITLE) ||
    hasPermission(PERMISSIONS.SCHEDULES_EDIT_HOMEWORK) ||
    hasPermission(PERMISSIONS.SCHEDULES_EDIT_ACTIVITIES) ||
    hasPermission(PERMISSIONS.SCHEDULES_EDIT_NOTES);

  const daysList = useMemo(
    () =>
      week?.activeDays?.length > 0
        ? week.activeDays
        : settings?.workDays || [
            "الأحد",
            "الإثنين",
            "الثلاثاء",
            "الأربعاء",
            "الخميس",
          ],
    [week?.activeDays, settings?.workDays],
  );
  const periodsCount = settings?.periodsCount || 6;
  const periodsList = useMemo(
    () => Array.from({ length: periodsCount }, (_, i) => i + 1),
    [periodsCount],
  );

  const [tableZoom, setTableZoom] = useState(1);

  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 1.2;
  const ZOOM_STEP = 0.1;
  // Keep the selected mobile day valid when work-day settings load or change.
  useEffect(() => {
    setSelectedMobileDay((currentDay) => {
      if (currentDay === "__all__") return "__all__";
      if (currentDay && daysList.includes(currentDay)) return currentDay;
      return "__all__";
    });
  }, [daysList.join("|")]);

  // Support single string or array of class names for multi-class filtering
  const selectedClassesList = useMemo(() => {
    if (Array.isArray(selectedClass)) {
      return selectedClass.map((c) => String(c || "").trim()).filter(Boolean);
    }
    const single = String(selectedClass || "").trim();
    return single ? [single] : [];
  }, [selectedClass]);

  const singleSelectedClass =
    selectedClassesList.length === 1 ? selectedClassesList[0] : "";

  // Filter schedules if one or more classes are selected
  const activeSchedules = useMemo(() => {
    if (selectedClassesList.length === 0) return schedules;
    return schedules.filter((s) =>
      selectedClassesList.includes((s.className || "").trim()),
    );
  }, [schedules, selectedClassesList]);

  // Group schedules by day and period
  const scheduleMatrix = useMemo(() => {
    const matrix = {};
    daysList.forEach((day) => {
      matrix[day] = {};
      periodsList.forEach((p) => {
        matrix[day][p] = [];
      });
    });

    activeSchedules.forEach((item) => {
      if (matrix[item.day] && matrix[item.day][item.period] !== undefined) {
        matrix[item.day][item.period].push(item);
      }
    });

    return matrix;
  }, [activeSchedules, daysList, periodsList]);

  // Calculate day dates relative to week start date
  const getDayDateFormatted = (dayName) => {
    if (!week?.startDate) return "";
    const dayNames = [
      "الأحد",
      "الإثنين",
      "الثلاثاء",
      "الأربعاء",
      "الخميس",
      "الجمعة",
      "السبت",
    ];
    const rawStartDate = String(week.startDate);
    const start = /^\d{4}-\d{2}-\d{2}$/.test(rawStartDate)
      ? new Date(`${rawStartDate}T00:00:00`)
      : new Date(rawStartDate);
    if (Number.isNaN(start.getTime())) return "";
    const startIdx = start.getDay();
    const targetIdx = dayNames.indexOf(dayName);
    if (targetIdx === -1) return "";

    let diff = targetIdx - startIdx;
    if (diff < 0) diff += 7;

    const targetDate = new Date(start);
    targetDate.setDate(start.getDate() + diff);

    return targetDate.toLocaleDateString("ar-SA", {
      month: "numeric",
      day: "numeric",
      // year: "numeric",
    });
  };

  // Check if current user can edit this specific cell
  const checkCanEditCell = (cellData) => {
    if (!cellData || readOnly) return false;
    if (canEditAny) return true;

    // If assigned to a custom/external teacher, regular teachers cannot edit it
    if (cellData.customTeacherName || cellData.teacher?.isCustom) {
      return false;
    }

    // For a teacher:
    // 1. If assigned to a teacher, it MUST match the current logged-in user
    if (cellData.teacher && user?._id) {
      const teacherObj = cellData.teacher;
      const cellTeacherId = (
        teacherObj._id || (typeof teacherObj === "string" ? teacherObj : null)
      )?.toString();
      if (!cellTeacherId || cellTeacherId !== user._id.toString()) {
        return false; // Assigned to another teacher!
      }
      return true; // Assigned to this teacher
    }

    // 2. If no teacher is assigned to this slot yet, allow editing if subject matches teacher's subjects
    if (
      !cellData.teacher &&
      !cellData.customTeacherName &&
      canEditGranular &&
      cellData.subject
    ) {
      const cellSubjectId = cellData.subject._id
        ? cellData.subject._id.toString()
        : cellData.subject.toString();
      const userSubjectIds = (user?.subjects || []).map((s) =>
        s._id ? s._id.toString() : s.toString(),
      );
      return userSubjectIds.includes(cellSubjectId);
    }

    return false;
  };

  const isTeacherSubject = (cellData) => {
    if (!cellData || !cellData.subject || !user) return false;
    const cellSubjectId = cellData.subject._id
      ? cellData.subject._id.toString()
      : cellData.subject.toString();
    const userSubjectIds = (user.subjects || []).map((s) =>
      s._id ? s._id.toString() : s.toString(),
    );
    return userSubjectIds.includes(cellSubjectId);
  };

  // Helper to get current cell value (either modified locally or from database record)
  const getCellValue = (cell, field) => {
    if (!cell || !cell._id) return "";
    if (localEdits[cell._id] && localEdits[cell._id][field] !== undefined) {
      return localEdits[cell._id][field];
    }
    return cell[field] || "";
  };

  // Handle local inline edit changes. Saving is debounced so typing stays smooth
  // while each row is persisted automatically after the user pauses.
  const handleInputChange = (cellId, field, value) => {
    setLocalEdits((prev) => ({
      ...prev,
      [cellId]: {
        ...(prev[cellId] || {}),
        [field]: value,
      },
    }));
  };

  // Auto-save each changed row after a short pause in typing.
  useEffect(() => {
    if (readOnly || !enableInlineEdit) return undefined;

    Object.keys(localEdits).forEach((cellId) => {
      if (autoSaveTimers.current[cellId]) {
        clearTimeout(autoSaveTimers.current[cellId]);
      }

      if (savingRowId === cellId) return;

      autoSaveTimers.current[cellId] = setTimeout(() => {
        const currentCell = schedules.find((item) => item._id === cellId);
        if (currentCell && checkCanEditCell(currentCell)) {
          handleSaveRow(currentCell);
        }
        delete autoSaveTimers.current[cellId];
      }, 2000);
    });

    return () => {
      Object.values(autoSaveTimers.current).forEach(clearTimeout);
    };
  }, [localEdits, readOnly, enableInlineEdit, schedules, savingRowId]);

  useEffect(
    () => () => {
      Object.values(autoSaveTimers.current).forEach(clearTimeout);
    },
    [],
  );

  // Open Copy Class Data Modal to copy to category classes
  const handleCopyClassData = (sourceCell) => {
    if (!sourceCell?._id || !sourceCell.className) return;
    setCopyModalCell(sourceCell);
  };

  // Full-week plan completion audit across all active days/periods (respects PE/life-skills homework exemption)
  const fullWeekAudit = useMemo(() => {
    const editableCells = schedules
      .filter(
        (c) =>
          daysList.includes(c.day) &&
          periodsList.includes(Number(c.period)) &&
          (canEditAny ? true : checkCanEditCell(c)),
      )
      .sort((a, b) => {
        const dayDiff = daysList.indexOf(a.day) - daysList.indexOf(b.day);
        if (dayDiff !== 0) return dayDiff;
        return Number(a.period) - Number(b.period);
      });

    const missingItems = [];
    let missingLesson = 0;
    let missingHomework = 0;

    editableCells.forEach((c) => {
      const lessonVal = localEdits[c._id]?.lessonTitle ?? c.lessonTitle;
      const homeworkVal = localEdits[c._id]?.homework ?? c.homework;
      const exemptHomework = isHomeworkExemptSubject(c.subject);

      const isLessonMissing = isBlank(lessonVal);
      const isHomeworkMissing = !exemptHomework && isBlank(homeworkVal);

      if (isLessonMissing) missingLesson += 1;
      if (isHomeworkMissing) missingHomework += 1;

      if (isLessonMissing || isHomeworkMissing) {
        const subjectName =
          typeof c.subject === "object"
            ? c.subject?.name || "مادة"
            : c.subject || "مادة";
        missingItems.push({
          id: c._id,
          day: c.day,
          period: Number(c.period),
          className: (c.className || "").trim() || "عام",
          subjectName,
          missingLesson: isLessonMissing,
          missingHomework: isHomeworkMissing,
        });
      }
    });

    const totalCells = editableCells.length;
    const completedAll = totalCells > 0 && missingItems.length === 0;
    const percent =
      totalCells > 0
        ? Math.round(((totalCells - missingItems.length) / totalCells) * 100)
        : 0;

    return {
      totalCells,
      missingLesson,
      missingHomework,
      missingItems,
      completedAll,
      percent,
    };
  }, [schedules, daysList, periodsList, canEditAny, localEdits, user?._id]);

  const prevCompletedRef = useRef(null);
  const prevWeekIdRef = useRef(week?._id);

  // Fire SweetAlert strictly ONCE when the teacher finishes the week's plan (100%)
  useEffect(() => {
    if (prevWeekIdRef.current !== week?._id) {
      prevWeekIdRef.current = week?._id;
      prevCompletedRef.current = null;
    }

    if (readOnly || !enableInlineEdit || fullWeekAudit.totalCells === 0) {
      prevCompletedRef.current = null;
      return;
    }

    const storageKey =
      week?._id && user?._id
        ? `swal_plan_completed_${user._id}_${week._id}`
        : null;

    if (prevCompletedRef.current === false && fullWeekAudit.completedAll) {
      const alreadyShown =
        storageKey &&
        typeof window !== "undefined" &&
        localStorage.getItem(storageKey) === "1";

      if (!alreadyShown) {
        if (storageKey && typeof window !== "undefined") {
          localStorage.setItem(storageKey, "1");
        }
        import("sweetalert2").then(({ default: Swal }) => {
          Swal.fire({
            icon: "success",
            title: "تم إنهاء خطة الأسبوع بنجاح!",
            text: `ممتاز! أكملت جميع الدروس والواجبات (${fullWeekAudit.totalCells} حصة) في ${week?.label || "هذا الأسبوع"}.`,
            confirmButtonText: "حسناً",
            confirmButtonColor: "#059669",
          });
        });
      }
    }

    prevCompletedRef.current = fullWeekAudit.completedAll;
  }, [
    fullWeekAudit.completedAll,
    fullWeekAudit.totalCells,
    week?._id,
    week?.label,
    user?._id,
    readOnly,
    enableInlineEdit,
  ]);

  const scrollToMissingSlot = (item) => {
    if (!item) return;
    setSelectedMobileDay("__all__");
    setExpandedDays((prev) => {
      const next = new Set(prev);
      next.add(item.day);
      return next;
    });
    setTimeout(() => {
      const candidates = Array.from(
        document.querySelectorAll(
          `[data-slot-key="${CSS.escape(`${item.day}-${item.period}`)}"]`,
        ),
      );
      const visibleTarget =
        candidates.find((el) => el.offsetParent !== null) || candidates[0];
      visibleTarget?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
  };

  const handleCheckPlanCompletion = async () => {
    const { default: Swal } = await import("sweetalert2");

    if (fullWeekAudit.totalCells === 0) {
      await Swal.fire({
        icon: "info",
        title: "لا توجد حصص مسندة",
        text: "لا توجد حصص قابلة للتعديل في هذا الأسبوع للتحقق منها.",
        confirmButtonText: "حسناً",
        confirmButtonColor: "#2563eb",
      });
      return;
    }

    if (fullWeekAudit.completedAll) {
      await Swal.fire({
        icon: "success",
        title: "الخطة مكتملة ومنتهية 100%",
        text: `جميع حصص الأسبوع (${fullWeekAudit.totalCells} حصة) مكتملة ولا توجد أي نواقص في الدروس أو الواجبات.`,
        confirmButtonText: "ممتاز",
        confirmButtonColor: "#059669",
      });
      return;
    }

    const itemsHtml = fullWeekAudit.missingItems
      .map((item) => {
        const missingParts = [
          item.missingLesson ? "عنوان الدرس" : null,
          item.missingHomework ? "الواجب" : null,
        ].filter(Boolean);

        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #fecaca;background:#fef2f2;border-radius:10px;text-align:right;font-size:12px;">
            <div>
              <div style="font-weight:800;color:#1e293b;">${escapeHtml(item.day)} — الحصة ${item.period}</div>
              <div style="color:#475569;font-size:11px;">فصل: ${escapeHtml(item.className)} • ${escapeHtml(item.subjectName)}</div>
            </div>
            <span style="background:#dc2626;color:#fff;padding:3px 8px;border-radius:999px;font-weight:700;font-size:11px;white-space:nowrap;">
              ناقص: ${escapeHtml(missingParts.join(" و"))}
            </span>
          </div>
        `;
      })
      .join("");

    const result = await Swal.fire({
      icon: "warning",
      title: `توجد نواقص في الخطة (${fullWeekAudit.missingItems.length} حصة)`,
      html: `
        <div dir="rtl" style="text-align:right;font-family:inherit;">
          <p style="font-size:13px;color:#475569;margin-bottom:10px;">
            إجمالي الحصص غير المكتملة: <strong style="color:#b91c1c;">${fullWeekAudit.missingItems.length}</strong> من أصل <strong>${fullWeekAudit.totalCells}</strong> حصة:
          </p>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;padding:2px;">
            ${itemsHtml}
          </div>
        </div>
      `,
      showDenyButton: true,
      confirmButtonText: "إغلاق",
      denyButtonText: "الانتقال لأول حصة ناقصة",
      confirmButtonColor: "#475569",
      denyButtonColor: "#2563eb",
    });

    if (result.isDenied && fullWeekAudit.missingItems[0]) {
      scrollToMissingSlot(fullWeekAudit.missingItems[0]);
    }
  };

  // Save a single row inline
  const handleSaveRow = async (cell) => {
    if (!cell || !cell._id) return;
    const edits = localEdits[cell._id];
    if (!edits || savingRowId === cell._id) {
      return;
    }

    // Freeze the exact edit set used by this request. The user may continue
    // typing while the request is in flight; newer values must never be erased
    // when this older request completes.
    const savedEditsSnapshot = { ...edits };

    const payload = {
      id: cell._id,
      lessonTitle:
        savedEditsSnapshot.lessonTitle !== undefined
          ? savedEditsSnapshot.lessonTitle
          : cell.lessonTitle || "",
      homework:
        savedEditsSnapshot.homework !== undefined
          ? savedEditsSnapshot.homework
          : cell.homework || "",
      activities:
        savedEditsSnapshot.activities !== undefined
          ? savedEditsSnapshot.activities
          : cell.activities || "",
      notes:
        savedEditsSnapshot.notes !== undefined
          ? savedEditsSnapshot.notes
          : cell.notes || "",
    };

    setSavingRowId(cell._id);
    try {
      if (onSaveCell) {
        await onSaveCell(payload);
      } else {
        await schedulesService.update(cell._id, payload);
      }

      // Mark success feedback for 2 seconds
      setSavedRowSuccess((prev) => ({ ...prev, [cell._id]: true }));
      setTimeout(() => {
        setSavedRowSuccess((prev) => {
          const next = { ...prev };
          delete next[cell._id];
          return next;
        });
      }, 2500);

      // Clean only values that are still equal to the request snapshot.
      // Values typed while saving remain dirty and will be saved afterwards.
      setLocalEdits((prev) => {
        const next = { ...prev };
        const currentEdits = next[cell._id];
        if (!currentEdits) return next;

        const remainingEdits = { ...currentEdits };
        Object.entries(savedEditsSnapshot).forEach(([field, value]) => {
          if (remainingEdits[field] === value) {
            delete remainingEdits[field];
          }
        });

        if (Object.keys(remainingEdits).length > 0) {
          next[cell._id] = remainingEdits;
        } else {
          delete next[cell._id];
        }
        return next;
      });

      // Auto-save completed silently — visual feedback is shown inline on each card.
      // toast.success() is not called here to avoid spamming the user while typing.
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل حفظ الخطة");
    } finally {
      setSavingRowId(null);
    }
  };

  // Save all modified rows at once
  const unsavedCount = Object.keys(localEdits).length;

  const handleSaveAll = async () => {
    if (unsavedCount === 0) {
      toast.info("لا توجد تعديلات غير محفوظة");
      return;
    }

    const updates = Object.entries(localEdits).map(([id, values]) => {
      const original = schedules.find((s) => s._id === id) || {};
      return {
        id,
        lessonTitle:
          values.lessonTitle !== undefined
            ? values.lessonTitle
            : original.lessonTitle || "",
        homework:
          values.homework !== undefined
            ? values.homework
            : original.homework || "",
        activities:
          values.activities !== undefined
            ? values.activities
            : original.activities || "",
        notes: values.notes !== undefined ? values.notes : original.notes || "",
      };
    });

    setBulkSaving(true);
    try {
      if (onBulkSave) {
        await onBulkSave(updates);
      } else {
        await schedulesService.bulkUpdateLessons(updates);
      }

      setLocalEdits({});
      toast.success(`تم حفظ جميع التعديلات (${updates.length} حصة) بنجاح 🎉`);
    } catch (err) {
      toast.error(err.response?.data?.message || "فشل حفظ التعديلات الجماعية");
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <div
      id="weekly-schedule-print-container"
      className="relative bg-linear-to-bl bg-gray-200/40 via-blue-200/80  rounded-2xl shadow-[0_20px_60px_-35px_rgba(15,23,42,0.45)] border border-slate-200 overflow-hidden p-3  space-y-5 sm:space-y-6 w-full max-w-full"
    >
      {/* 1) School Header & Visual Branding */}
      <div className="relative">
        <div className="grid grid-cols-1  gap-4 items-center text-center md:text-right">
          {/* Ministry / Department info */}
          <div className="text-xs text-slate-600 space-y-1 font-medium leading-relaxed">
            <p className="font-bold text-sm  text-green-700">
              {settings?.ministryHeader || "الإدارة العامة للتعليم"}
            </p>
          </div>

          {/* School Name & Title */}
          <div className="text-center space-y-1">
            {/* Logo & Week Info */}
            <div className="flex flex-col items-center  justify-center gap-">
              {settings?.logo ? (
                <img
                  src={getLogoUrl(settings.logo)}
                  alt="School Logo"
                  className="h-20 w-auto object-contain"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 font-black text-lg shadow-xs">
                  🏫
                </div>
              )}
              <div className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-xl border border-slate-200">
                {week?.label || "الأسبوع الدراسي"}
              </div>
            </div>
            <h2 className="sm:text-2xl font-black text-slate-900 tracking-tight">
              {settings?.schoolName || "مدرسة الشروق التربية"}
            </h2>
            <div className="inline-flex flex-wrap items-center justify-center gap-1  text-gray-600 text-[10px] sm:text-sm font-bold px-2 py-1.5 rounded-full shadow-xs">
              <span> الخطة لـ </span>
              {selectedClassesList.length > 0 ? (
                <>
                  <span className="text-blue-300">•</span>
                  {selectedClassesList.map((cls) => (
                    <span
                      key={cls}
                      className={`px-2 py-0.5 rounded-full text-xs font-black shadow-xs ${getClassBadgeStyle(cls).solid}`}
                    >
                      فصل: {cls}
                    </span>
                  ))}
                </>
              ) : (
                <>
                  <span className="text-blue-300">•</span>
                  <span className="bg-blue-600 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                    جميع الفصول
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500 font-semibold inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full">
              {settings?.academicYear || "1447-1448هـ"} —{" "}
              {settings?.term || "الفصل الدراسي الأول"}
            </p>

            {singleSelectedClass && onShareClass && (
              <div className="pt-1 no-print no-export">
                <button
                  type="button"
                  onClick={() => onShareClass(singleSelectedClass)}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black px-3 py-1 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <span>📲</span>
                  <span>مشاركة جدول {singleSelectedClass} عبر واتساب</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {unsavedCount > 0 && !readOnly && (
        <div
          className="bg-blue-50 border border-blue-200 text-blue-900 p-3 rounded-2xl flex items-center justify-between gap-2 no-print no-export shadow-xs"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <span className="text-base animate-pulse">☁️</span>
            <span className="text-xs sm:text-sm font-bold">
              يوجد ({unsavedCount}) تعديل يتم حفظه تلقائياً...
            </span>
          </div>
          <button
            type="button"
            disabled={bulkSaving}
            onClick={handleSaveAll}
            className="shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-xs transition cursor-pointer"
          >
            {bulkSaving ? "جارٍ الحفظ..." : "حفظ الآن"}
          </button>
        </div>
      )}
      {/* Verify Plan Completion Action Bar */}
      
{!readOnly && enableInlineEdit && fullWeekAudit.totalCells > 0 && (
  <div
    dir="rtl"
    className="no-print no-export group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm transition-all duration-300 hover:shadow-md"
  >
    {/* شريط التقدم العلوي */}
    <div className="absolute inset-x-0 top-0 h-1 bg-slate-100">
      <div
        className={`h-full transition-all duration-700 ease-out ${
          fullWeekAudit.completedAll
            ? "bg-emerald-500"
            : "bg-linear-to-l from-amber-400 to-orange-500"
        }`}
        style={{
          width: `${Math.round(
            ((fullWeekAudit.totalCells - fullWeekAudit.missingItems.length) /
              fullWeekAudit.totalCells) *
              100
          )}%`,
        }}
      />
    </div>

    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5">
      {/* الحالة */}
      <div className="flex items-start gap-3.5 sm:items-center">
        {/* أيقونة الحالة */}
        <div
          className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-105 ${
            fullWeekAudit.completedAll
              ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100"
              : "bg-amber-50 text-amber-600 ring-1 ring-amber-100"
          }`}
        >
          {fullWeekAudit.completedAll ? (
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          )}

          {/* نقطة نبض عند النواقص */}
          {!fullWeekAudit.completedAll && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-500" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium tracking-wide text-slate-400">
              حالة الخطة الأسبوعية
            </span>

            {/* نسبة الإنجاز */}
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                fullWeekAudit.completedAll
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              {Math.round(
                ((fullWeekAudit.totalCells - fullWeekAudit.missingItems.length) /
                  fullWeekAudit.totalCells) *
                  100
              )}
              %
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3
              className={`text-sm font-bold leading-tight sm:text-[15px] ${
                fullWeekAudit.completedAll
                  ? "text-emerald-800"
                  : "text-amber-800"
              }`}
            >
              {fullWeekAudit.completedAll
                ? "الخطة مكتملة بنجاح ✨"
                : "الخطة تحتاج إلى مراجعة"}
            </h3>

            {!fullWeekAudit.completedAll && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-100">
                <span className="font-black tabular-nums">
                  {fullWeekAudit.missingItems.length}
                </span>
                <span>حصة بها نواقص</span>
              </span>
            )}
          </div>

          {/* ملخص سريع */}
          <p className="text-xs text-slate-500">
            {fullWeekAudit.completedAll
              ? "كل الحصص مكتملة وجاهزة للمراجعة النهائية"
              : `تم إنجاز ${fullWeekAudit.totalCells - fullWeekAudit.missingItems.length} من ${fullWeekAudit.totalCells} حصة`}
          </p>
        </div>
      </div>

      {/* الأزرار */}
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
        {/* زر الفحص الرئيسي */}
        <button
          type="button"
          onClick={handleCheckPlanCompletion}
          className={`group/btn relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl px-5 py-3 text-xs font-bold text-white shadow-sm transition-all duration-200 sm:w-auto ${
            fullWeekAudit.completedAll
              ? "bg-emerald-600 hover:bg-emerald-700 hover:shadow-emerald-200/50"
              : "bg-slate-800 hover:bg-blue-700 hover:shadow-blue-200/40"
          } hover:-translate-y-0.5 active:translate-y-0`}
        >
          {/* تأثير اللمعان */}
          <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover/btn:translate-x-full" />

          <svg
            className="h-4 w-4 transition-transform duration-200 group-hover/btn:scale-110"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
            />
          </svg>
          <span>فحص اكتمال الخطة</span>
        </button>

    
      </div>
    </div>


  </div>
)}


      {/* View Switcher Controls on Mobile */}
      <div className="flex md:hidden items-center justify-between bg-sky-700 p-1 rounded-2xl text-xs no-print no-export shadow-sm">
        <span className="font-bold  text-white/80 px-2">طريقة العرض</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMobileLayout("cards")}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all ${mobileLayout === "cards" ? "bg-white text-slate-900 shadow-sm" : "text-white/70 hover:text-white"}`}
          >
            📱 بطاقات سهلة
          </button>
          <button
            type="button"
            onClick={() => setMobileLayout("table")}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all ${mobileLayout === "table" ? "bg-white text-slate-900 shadow-sm" : "text-white/70 hover:text-white"}`}
          >
            📊 جدول كامل
          </button>
        </div>
      </div>
      {/* Line */}
      <div className="h-0.5 w-full bg-gray-500/80 rounded-full" />

      {/* ========================================================================= */}
      {/* MOBILE CARDS VIEW: Direct Inline Inputs on Phone                          */}
      {/* ========================================================================= */}
      <div
        className={`schedule-mobile-cards-container no-export ${
          mobileLayout === "cards" ? "block md:hidden space-y-3.5" : "hidden"
        }`}
      >
  

        {/* Day Selector Pills — "الكل" is default */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full no-scrollbar">
          {/* "الكل" pill */}
          <button
            type="button"
            onClick={() => setSelectedMobileDay("__all__")}
            className={`shrink-0 px-3 py-1.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              selectedMobileDay === "__all__"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            <span>📅 كل الايام لـ</span>
            {selectedClassesList.length > 0 ? (
              <>
                {selectedClassesList.map((cls) => (
                  <span
                    key={cls}
                    className={`px-2 py-0.5 rounded-full text-xs font-black shadow-xs ${getClassBadgeStyle(cls).solid}`}
                  >
                     {cls}
                  </span>
                ))}
              </>
            ) : (
              <>
                <span className="bg-blue-600 text-white px-1.5 py-0.5 rounded-full text-[11px] font-bold">
                  جميع الفصول
                </span>
              </>
            )}
          </button>
          {daysList.map((day) => {
            const isSel = selectedMobileDay === day;
            const entriesCount = periodsList.reduce((acc, p) => {
              const slots = scheduleMatrix[day]?.[p] || [];
              const count = canEditAny
                ? slots.length
                : slots.filter((c) => checkCanEditCell(c)).length;
              return acc + count;
            }, 0);
            const hasNoLessons = entriesCount === 0;

            // Count missing lessons for this day
            const dayMissing = periodsList.reduce((acc, p) => {
              const slots = scheduleMatrix[day]?.[p] || [];
              const visible = canEditAny
                ? slots
                : slots.filter((c) => checkCanEditCell(c));
              return (
                acc +
                visible.filter((c) => isBlank(getCellValue(c, "lessonTitle")))
                  .length
              );
            }, 0);

            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedMobileDay(day)}
                className={`shrink-0 px-3 py-1.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                  isSel
                    ? "bg-blue-600 text-white shadow-xs"
                    : hasNoLessons
                      ? "bg-gray-100 text-gray-400 hover:bg-gray-200"
                      : dayMissing > 0
                        ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                <span>{day}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isSel
                      ? "bg-white/25 text-white"
                      : hasNoLessons
                        ? "bg-gray-200 text-gray-400"
                        : dayMissing > 0
                          ? "bg-red-200 text-red-700"
                          : "bg-gray-200 text-gray-600"
                  }`}
                >
                  {entriesCount}
                </span>
                {!hasNoLessons && dayMissing > 0 && !isSel && (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
              </button>
            );
          })}
        </div>

        {/* Render periods — show all days or just the selected one */}
        {(selectedMobileDay === "__all__" ? daysList : [selectedMobileDay]).map(
          (currentDay) => {
            const isDayCollapsed = !expandedDays.has(currentDay);
            const dayHasLessons = periodsList.some((p) => {
              const slots = scheduleMatrix[currentDay]?.[p] || [];
              return canEditAny
                ? slots.length > 0
                : slots.some((c) => checkCanEditCell(c));
            });
            return (
              <div key={currentDay} className="space-y-3">
                {/* Day Banner — click to collapse/expand */}
                <button
                  type="button"
                  onClick={() => toggleDayExpand(currentDay)}
                  className="w-full flex items-center justify-between bg-slate-800 text-white px-3.5 py-2 rounded-2xl text-xs font-bold sticky top-0 z-10 shadow-sm transition-colors hover:bg-slate-700 active:bg-slate-900"
                >
                  <span className="flex items-center gap-1.5">
                    <span>📅</span>
                    <span>
                      {currentDay} ({getDayDateFormatted(currentDay)})
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {(() => {
                      let dayTotal = 0;
                      let dayMissing = 0;

                      periodsList.forEach((p) => {
                        const slots = scheduleMatrix[currentDay]?.[p] || [];
                        const visible = canEditAny
                          ? slots
                          : slots.filter((c) => checkCanEditCell(c));
                        dayTotal += visible.length;
                        dayMissing += visible.filter((c) =>
                          isBlank(getCellValue(c, "lessonTitle")),
                        ).length;
                      });

                      // لا توجد حصص في هذا اليوم
                      if (dayTotal === 0) {
                        return (
                          <span className="bg-slate-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                            لا توجد حصص لـفصل
                            {selectedClassesList.length > 0 ? (
                              <>
                                {selectedClassesList.map((cls) => (
                                  <span
                                    key={cls}
                                    className={`text-sky-200`}
                                  >
                                   , {cls}
                                  </span>
                                ))}
                              </>
                            ) : (
                              <>
                                <span>
                                  جميع الفصول
                                </span>
                              </>
                            )}
                          </span>
                        );
                      }

                      return dayMissing > 0 ? (
                        <span className="bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse">
                          {dayMissing} ناقص
                        </span>
                      ) : (
                        <span className="bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                          ✓ مكتمل لـ
                          {selectedClassesList.length > 0 ? (
                            <>
                              {selectedClassesList.map((cls) => (
                                <span
                                  key={cls}
                                  className={``}
                                >
                                 , {cls}
                                </span>
                              ))}
                            </>
                          ) : (
                            <>
                              <span >
                                جميع الفصول
                              </span>
                            </>
                          )}
                        </span>
                      );
                    })()}
                    {/* Chevron */}
                    <svg
                      className={`w-4 h-4 transition-transform duration-200 ${isDayCollapsed ? "rotate-180" : "rotate-0"}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.5}
                        d="M5 15l7-7 7 7"
                      />
                    </svg>
                  </span>
                </button>

                {/* Period Cards — hidden when day is collapsed */}
                {!isDayCollapsed && dayHasLessons && (
                  <div className="space-y-3">
                    {periodsList.map((period) => {
                      const cellEntries =
                        scheduleMatrix[currentDay]?.[period] || [];

                      // For non-admin teachers: only show cells assigned to this teacher!
                      const visibleEntries = canEditAny
                        ? cellEntries
                        : cellEntries.filter((cell) => checkCanEditCell(cell));

                      if (visibleEntries.length === 0) {
                        // If teacher has no class assigned in this period -> show Lock card!
                        if (!canEditAny) {
                          return (
                            <div
                              key={`${currentDay}-${period}`}
                              className="p-2 bg-linear-to-r bg-slate-100/70 via-gray-300 border border-slate-200/80 rounded-2xl flex items-center justify-between shadow-2xs"
                            >
                              <div className="flex items-center gap-3">
                                <span className="w-7 h-7 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center font-black text-xs">
                                  {period}
                                </span>
                                <div>
                                  <span className="font-bold text-xs text-slate-700 block">
                                    الحصة {period}
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-medium">
                                    حصة غير مسندة لجدولك
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold shadow-2xs">
                                <Lock size={13} className="text-amber-500" />
                                <span>مغلق</span>
                              </div>
                            </div>
                          );
                        }

                        // Admin empty slot
                        return (
                          <div
                            key={`${currentDay}-${period}`}
                            className="p-2 bg-slate-50 border border-dashed border-slate-300 rounded-2xl flex items-center justify-between gap-3 text-xs text-slate-500"
                          >
                            <div>
                              <span className="font-bold block text-slate-700">
                                الحصة {period}
                              </span>
                              <span>لا توجد حصة مسندة</span>
                            </div>
                            {isSuperAdmin && onEditCell && (
                              <button
                                type="button"
                                onClick={() =>
                                  onEditCell(
                                    null,
                                    currentDay,
                                    period,
                                    singleSelectedClass,
                                  )
                                }
                                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:bg-blue-700"
                                title="إضافة حصة وتحديد المادة والمدرس والفصل"
                              >
                                <span>＋</span>
                                <span>إضافة حصة</span>
                              </button>
                            )}
                          </div>
                        );
                      }

                      return visibleEntries.map((cell, entryIdx) => {
                        const canEdit =
                          checkCanEditCell(cell) &&
                          !readOnly &&
                          enableInlineEdit;
                        const lockedCell = !canEdit;
                        const isDirty = Boolean(localEdits[cell._id]);
                        const isSaved = Boolean(savedRowSuccess[cell._id]);
                        const isSaving = savingRowId === cell._id;
                        const classStyle = getClassBadgeStyle(cell.className);
                        const lessonMissing = isBlank(
                          getCellValue(cell, "lessonTitle"),
                        );
                        const homeworkMissing = isBlank(
                          getCellValue(cell, "homework"),
                        );
                        const hasMissing =
                          canEdit && (lessonMissing || homeworkMissing);

                        return (
                          <div
                            key={
                              cell._id || `${currentDay}-${period}-${entryIdx}`
                            }
                            data-slot-key={`${currentDay}-${period}`}
                            className={`p-2 rounded-2xl border shadow-xs transition-all space-y-3 ${
                              lockedCell
                                ? "bg-slate-100 border-slate-300 text-slate-700"
                                : isSaved
                                  ? "bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-300"
                                  : isDirty
                                    ? "bg-amber-50/60 border-amber-300 ring-1 ring-amber-300"
                                    : hasMissing
                                      ? "bg-white border-red-200 ring-1 ring-red-100"
                                      : "bg-white border-gray-200"
                            }`}
                          >
                            {/* Card Header */}
                            <div className="flex items-center justify-between border-b border-gray-300  pb-2">
                              <div className="flex items-center gap-2">
                                <span className="w-7 h-7 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-xs">
                                  {period}
                                </span>
                                {cell.className && (
                                  <span
                                    className={`text-xs font-black px-2 py-0.5 rounded-lg border ${classStyle.badge}`}
                                  >
                                    {cell.className}
                                  </span>
                                )}
                                <span className="font-bold text-xs text-slate-800">
                                  {typeof cell.subject === "object"
                                    ? cell.subject?.name || "المادة"
                                    : cell.subject || "المادة"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                {/* Missing fields indicator */}
                                {canEdit && lessonMissing && (
                                  <span className="bg-red-500 p-1 rounded-full animate-pulse" />
                                )}
                                {canEdit && homeworkMissing && (
                                  <span className="bg-orange-500 p-1 rounded-full animate-pulse" />
                                )}
                                {isSuperAdmin && onEditCell && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onEditCell(
                                        cell,
                                        currentDay,
                                        period,
                                        cell.className || singleSelectedClass,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-black text-blue-700 transition hover:bg-blue-100"
                                    title="تعديل المادة والمدرس والفصل والقاعة"
                                  >
                                    <span>✎</span>
                                    <span>تعديل بيانات الحصة</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Inline Form Fields */}
                            <div className="space-y-2">
                              {/* Lesson Title */}
                              <div>
                                <div className="flex items-center justify-between mb-2">
                                  <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                    <span>📖</span>
                                    <span>عنوان الدرس:</span>
                                  </label>
                                  {cell._id && (
                                    <AILessonSuggest
                                      cell={cell}
                                      onApply={handleInputChange}
                                      peerSchedules={schedules}
                                    />
                                  )}
                                </div>
                                {canEdit ? (
                                  <input
                                    type="text"
                                    value={getCellValue(cell, "lessonTitle")}
                                    onChange={(e) =>
                                      handleInputChange(
                                        cell._id,
                                        "lessonTitle",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="اكتب عنوان وموضوع الدرس هنا..."
                                    className={`w-full min-h-13 px-3 py-3 text-xs font-semibold text-slate-900 border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all ${lessonMissing ? "bg-red-50 border-red-300 placeholder:text-red-400" : "bg-white border-gray-200"}`}
                                  />
                                ) : (
                                  <p
                                    className={`text-xs font-bold p-2 border rounded-xl ${
                                      isBlank(cell.lessonTitle)
                                        ? "bg-red-50 border-red-300 text-red-700"
                                        : "bg-slate-200/80 border-slate-300 text-slate-900"
                                    }`}
                                  >
                                    {isBlank(cell.lessonTitle) ? (
                                      <span className="text-red-600 italic font-bold">
                                        ⚠ لم يُسجل عنوان الدرس
                                      </span>
                                    ) : (
                                      cell.lessonTitle
                                    )}
                                  </p>
                                )}
                              </div>

                              {/* Homework & Activities */}
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                    <span>📝</span>
                                    <span>الواجبات:</span>
                                    {canEdit && homeworkMissing && (
                                      <span className="text-orange-500 mr-1">
                                        (مطلوب ⚠)
                                      </span>
                                    )}
                                  </label>
                                </div>
                                {canEdit ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      value={getCellValue(cell, "homework")}
                                      onChange={(e) =>
                                        handleInputChange(
                                          cell._id,
                                          "homework",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="الواجب المنزلي (مثال: صـ 25 تمرين 3)"
                                      className={`w-full min-h-13 px-3 py-3 text-xs text-slate-900 border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all ${homeworkMissing ? "bg-red-50 border-red-300 placeholder:text-red-400" : "bg-white border-gray-200"}`}
                                    />
                                    <input
                                      type="text"
                                      value={getCellValue(cell, "activities")}
                                      onChange={(e) =>
                                        handleInputChange(
                                          cell._id,
                                          "activities",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="الأنشطة الصفية (اختياري)"
                                      className="w-full min-h-13 px-3 py-3 text-xs text-slate-900 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm transition-all"
                                    />
                                  </div>
                                ) : (
                                  <p
                                    className={`text-xs p-2 border rounded-xl ${
                                      isBlank(cell.homework)
                                        ? "bg-red-50 border-red-300 text-red-700 font-bold"
                                        : "bg-slate-200/80 border-slate-300 text-slate-800"
                                    }`}
                                  >
                                    {isBlank(cell.homework) ? (
                                      <span className="text-red-700 font-bold">
                                        ⚠ الواجب غير مسجل
                                      </span>
                                    ) : (
                                      `واجب: ${cell.homework}`
                                    )}
                                    {cell.activities
                                      ? ` | نشاط: ${cell.activities}`
                                      : ""}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Auto-save status */}
                            <div className="flex items-center justify-end pt-1 border-t border-slate-100">
                              <span
                                className="text-[11px] font-bold"
                                aria-live="polite"
                              >
                                {isSaving ? (
                                  <span className="text-blue-600">
                                    ⏳ جارٍ الحفظ تلقائيًا...
                                  </span>
                                ) : isDirty ? (
                                  <span className="text-amber-600">
                                    ● سيتم الحفظ تلقائيًا
                                  </span>
                                ) : isSaved ? (
                                  <span className="text-emerald-600">
                                    ✓ تم الحفظ تلقائيًا
                                  </span>
                                ) : (
                                  <span className="text-slate-400">
                                    محفوظ تلقائيًا
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      });
                    })}
                  </div>
                )}
                {/* Period Cards — hidden when day is collapsed */}
                {!isDayCollapsed && !dayHasLessons && (
                  <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-center text-xs font-bold text-slate-500">
                    📭 لا توجد لك حصص في هذا اليوم لـ
                    {selectedClassesList.length > 0 ? (
                      <>
                        {selectedClassesList.map((cls) => (
                          <span
                            key={cls}
                            className={`text-blue-600`}
                          >
                            فصل: {cls}
                          </span>
                        ))}
                      </>
                    ) : (
                      <>
                        <span className="text-blue-300">•</span>
                        <span className="bg-blue-600 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                          جميع الفصول
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          },
        )}
      </div>

      {/* ========================================================================= */}
      {/* DESKTOP / TABLE VIEW: Direct Inline Table Inputs                         */}
      {/* ========================================================================= */}
      <div
        className={`schedule-desktop-table-container  ${
          mobileLayout === "table" ? "block" : "hidden md:block"
        }`}
      >
        <div className="flex items-center justify-center gap-1 mb-1 md:hidden">
          <button
            type="button"
            onClick={() =>
              setTableZoom((z) =>
                Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)),
              )
            }
            disabled={tableZoom >= MAX_ZOOM}
            className="w-9 h-9 rounded-xl border bg-white shadow-sm
      text-slate-800 disabled:opacity-40"
            aria-label="تكبير الجدول"
          >
            +
          </button>

          <span className="text-xs font-bold text-slate-600 min-w-10 text-center">
            {Math.round(tableZoom * 100)}%
          </span>

          <button
            type="button"
            onClick={() =>
              setTableZoom((z) =>
                Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)),
              )
            }
            disabled={tableZoom <= MIN_ZOOM}
            className="w-9 h-9 rounded-xl border bg-white shadow-sm
      text-slate-800 disabled:opacity-40"
            aria-label="تصغير الجدول"
          >
            −
          </button>

          <button
            type="button"
            onClick={() => setTableZoom(1)}
            className="px-2 h-9 rounded-xl border bg-white shadow-sm
      text-xs font-bold text-slate-700"
          >
            إعادة ضبط
          </button>
        </div>
        <div className="overflow-x-auto schedule-table-wrap rounded-2xl border  border-slate-300">
          <table
            style={{
              transform: `scale(${tableZoom})`,
              transformOrigin: "top right",
              width: `${100 / tableZoom}%`,
            }}
            className="w-full text-right border-separate border-spacing-0 min-w-245"
          >
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-950 text-white text-xs sm:text-sm">
                <th className="border border-slate-700 p-2 w-32 text-center font-bold">
                  اليوم والتاريخ
                </th>
                <th className="border border-slate-700 px-2 py-3 w-14 text-center font-bold">
                  الحصة
                </th>
                {!singleSelectedClass && (
                  <th className="border border-slate-700 p-2 w-28 font-bold text-center">
                    الفصل
                  </th>
                )}
                <th className="border border-slate-700 p-2 w-40 font-bold">
                  المادة والمعلم
                </th>
                <th className="border border-slate-700 p-2 font-bold min-w-65">
                  عنوان الدرس والموضوع
                </th>
                <th className="border border-slate-700 p-2 font-bold min-w-55">
                  الواجبات والأنشطة
                </th>
                <th className="border border-slate-700 p-2 w-36 font-bold">
                  الملاحظات
                </th>
                <th className="border border-slate-700 p-2 w-24 text-center font-bold no-export no-print">
                  الحالة
                </th>
              </tr>
            </thead>
            <tbody className="text-xs sm:text-sm text-slate-800">
              {daysList.map((day, dayIndex) => {
                const dayDateFormatted = getDayDateFormatted(day);
                const dayBg =
                  dayIndex % 2 === 0 ? "bg-white" : "bg-slate-100/70";

                return periodsList.map((period, periodIndex) => {
                  const cellEntries = scheduleMatrix[day]?.[period] || [];
                  const cell = canEditAny
                    ? cellEntries[0] || null
                    : cellEntries.find((c) => checkCanEditCell(c)) || null;
                  const canEdit = checkCanEditCell(cell) && !readOnly;
                  const dayBorderTop =
                    dayIndex > 0 && periodIndex === 0
                      ? "!border-t-[4px] !border-t-slate-900 day-separator-border"
                      : "";
                  const dayBorderBottom =
                    dayIndex < daysList.length - 1 &&
                    periodIndex === periodsCount - 1
                      ? "!border-b-[3px] !border-b-slate-900"
                      : "";
                  const daySeparation =
                    `${dayBorderTop} ${dayBorderBottom}`.trim();
                  const isMySubject = isTeacherSubject(cell);
                  const isDirty = cell && Boolean(localEdits[cell._id]);
                  const isSaved = cell && Boolean(savedRowSuccess[cell._id]);
                  const isSaving = cell && savingRowId === cell._id;

                  return (
                    <tr
                      key={`${day}-${period}`}
                      data-slot-key={`${day}-${period}`}
                      className={`${dayBg} hover:bg-amber-100/40 transition-colors ${!canEdit ? "bg-slate-100/90 text-slate-700" : ""} ${
                        isDirty
                          ? "bg-amber-50/70"
                          : isSaved
                            ? "bg-emerald-50/70"
                            : isMySubject
                              ? "bg-blue-50/40"
                              : "hover:bg-blue-50/20"
                      }`}
                    >
                      {/* Day Column with RowSpan (only on first period of each day) */}
                      {periodIndex === 0 && (
                        <td
                          rowSpan={periodsCount}
                          className={`border border-slate-400 p-3 text-center align-middle font-bold text-white border-r-4 ${
                            dayIndex > 0
                              ? "border-t-4! border-t-slate-900! day-separator-border"
                              : ""
                          } ${
                            dayIndex % 2 === 0
                              ? "bg-slate-900 border-r-blue-500"
                              : "bg-slate-950 border-r-indigo-500"
                          }`}
                        >
                          <div className="text-base font-black tracking-wide">
                            {day}
                          </div>
                          <div className="text-xs text-blue-200 font-bold mt-1 bg-white/10 px-2 py-0.5 rounded-md inline-block">
                            {dayDateFormatted}
                          </div>
                        </td>
                      )}

                      {/* Period Number */}
                      <td
                        className={`border border-slate-300 px-2 py-2.5 text-center font-bold text-slate-700 bg-slate-100/60 align-middle ${daySeparation}`}
                      >
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-slate-800 text-white text-xs font-black shadow-xs">
                          {period}
                        </span>
                      </td>

                      {/* Class Column if viewing All or Multiple Classes */}
                      {!singleSelectedClass && (
                        <td
                          className={`border border-slate-300 p-2 text-center align-middle ${daySeparation}`}
                        >
                          {cellEntries.length > 0 ? (
                            <div className="flex flex-wrap gap-1 justify-center">
                              {cellEntries.map((c, i) => {
                                const cStyle = getClassBadgeStyle(c.className);
                                return (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() =>
                                      c.className &&
                                      onSelectClass &&
                                      onSelectClass(c.className)
                                    }
                                    className={`inline-block font-black px-2.5 py-1 rounded-lg text-xs cursor-pointer border shadow-xs transition-all hover:scale-105 ${cStyle.badge}`}
                                    title="عرض خطة هذا الفصل"
                                  >
                                    {c.className || "عام"}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-slate-300 text-xs italic">
                              —
                            </span>
                          )}
                        </td>
                      )}

                      {/* Subject & Teacher */}
                      <td
                        className={`border border-slate-300 p-2.5 align-middle ${!canEdit ? "bg-slate-100/90" : ""} ${daySeparation}`}
                      >
                        {cell?.subject ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    cell.subject.color || "#3b82f6",
                                }}
                              />
                              <span className="font-bold text-slate-900">
                                {typeof cell.subject === "object"
                                  ? cell.subject?.name || "المادة"
                                  : cell.subject}
                              </span>
                            </div>
                            {(cell.teacher?.name || cell.customTeacherName) && (
                              <p className="text-xs text-slate-500">
                                👨‍🏫{" "}
                                {cell.teacher?.name || cell.customTeacherName}
                              </p>
                            )}
                            {cell.className && singleSelectedClass && (
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${getClassBadgeStyle(cell.className).badge}`}
                              >
                                {cell.className}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs italic text-nowrap text-center">
                            — (حصة غير محددة لك)
                          </span>
                        )}
                      </td>

                      {/* Lesson Title — Direct Inline Input */}
                      <td
                        className={`border border-slate-300 p-0 align-middle ${!canEdit ? "bg-slate-100/90" : ""} ${cell && isBlank(getCellValue(cell, "lessonTitle")) ? "bg-red-50/70" : ""} ${daySeparation}`}
                      >
                        {cell ? (
                          <div className="flex flex-col h-full min-h-23 relative">
                            {canEdit && enableInlineEdit ? (
                              <input
                                type="text"
                                value={getCellValue(cell, "lessonTitle")}
                                onChange={(e) =>
                                  handleInputChange(
                                    cell._id,
                                    "lessonTitle",
                                    e.target.value,
                                  )
                                }
                                onFocus={() => setIsInputFocused(true)}
                                onBlur={() => setIsInputFocused(false)}
                                placeholder="اكتب عنوان الدرس والموضوع..."
                                className={`w-full flex-1 min-h-17 px-3 py-3 text-xs font-semibold text-slate-900 border-0 rounded-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:bg-blue-50/20 transition-all ${
                                  isBlank(getCellValue(cell, "lessonTitle"))
                                    ? "bg-red-50 placeholder:text-red-400"
                                    : "bg-white"
                                }`}
                              />
                            ) : (
                              <p className="text-slate-900 font-bold leading-relaxed px-2 py-2 flex-1">
                                {cell.lessonTitle || (
                                  <span className="text-slate-300 text-xs italic font-normal">
                                    لم يُسجّل الدرس بعد
                                  </span>
                                )}
                              </p>
                            )}

                            {canEdit && enableInlineEdit && (
                              <div
                                className="px-1 absolute left-1 bottom-1 pb-0.5 no-print no-export z-10 opacity-75 hover:opacity-100 transition-opacity"
                                onMouseDown={(e) => e.stopPropagation()}
                              >
                                <AILessonSuggest
                                  cell={cell}
                                  onApply={(scheduleId, field, value) => {
                                    handleInputChange(scheduleId, field, value);
                                  }}
                                  peerSchedules={schedules}
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300 text-xs italic">
                            <p
                              className="flex justify-center text-amber-500 hover:animate-spin"
                              title="مغلق وغير مسند لك"
                            >
                              <Lock size={20} />
                            </p>
                          </span>
                        )}
                      </td>

                      {/* Homework & Activities — Direct Inline Input */}
                      <td
                        className={`border border-slate-300 p-0 align-middle ${!canEdit ? "bg-slate-100/90" : ""} ${cell && isBlank(getCellValue(cell, "homework")) ? "bg-red-50/70" : ""} ${daySeparation}`}
                      >
                        {cell ? (
                          canEdit && enableInlineEdit ? (
                            <div className="space-y-1 relative group h-full min-h-23 p-1.5">
                              <div className="flex items-center relative ">
                                <span
                                  className={`text-[10px] -top-3.5  -left-1 absolute text-nowrap p-1 rounded ${
                                    isBlank(getCellValue(cell, "homework"))
                                      ? ""
                                      : "bg-sky-300/10 text-blue-500"
                                  }`}
                                >
                                  {isBlank(getCellValue(cell, "homework"))
                                    ? ""
                                    : "الواجب"}
                                </span>
                                <input
                                  type="text"
                                  value={getCellValue(cell, "homework")}
                                  onChange={(e) =>
                                    handleInputChange(
                                      cell._id,
                                      "homework",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="الواجب المنزلي..."
                                  className={`w-full min-h-10.5 px-3 py-2.5 text-xs text-slate-900 rounded-none focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:bg-blue-50/20 transition-all ${isBlank(getCellValue(cell, "homework")) ? "bg-red-50!  placeholder:text-red-500" : "bg-white"}`}
                                />
                              </div>
                              <div className="h-px w-full bg-gray-600" />
                              <div className="flex items-center relative">
                                <span className="text-[10px] text-green-500 -top-1 -left-1 absolute  bg-green-300/10 p-1 rounded">
                                  نشاط{" "}
                                </span>
                                <input
                                  type="text"
                                  value={getCellValue(cell, "activities")}
                                  onChange={(e) =>
                                    handleInputChange(
                                      cell._id,
                                      "activities",
                                      e.target.value,
                                    )
                                  }
                                  placeholder={
                                    cell.activities
                                      ? "الأنشطة الصفية..."
                                      : "لا يوجد"
                                  }
                                  className="w-full min-h-10.5 px-3 py-2.5 text-[11px] text-slate-700 bg-white border-0 rounded-none focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:bg-emerald-50/20 transition-all"
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              {isBlank(cell.homework) ? (
                                <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-300 px-2 py-1.5 rounded-lg">
                                  ⚠ الواجب غير مسجل
                                </div>
                              ) : (
                                <div className="text-xs text-slate-800">
                                  <span className="font-bold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded text-[11px] ml-1">
                                    واجب:
                                  </span>
                                  <span>{cell.homework}</span>
                                </div>
                              )}
                              {cell.activities && (
                                <div className="text-xs text-slate-800">
                                  <span className="font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded text-[11px] ml-1">
                                    نشاط:
                                  </span>
                                  <span>{cell.activities}</span>
                                </div>
                              )}
                              {cell.homework && !cell.activities && (
                                <span className="text-slate-300 text-xs italic">
                                  لا يوجد نشاط
                                </span>
                              )}
                            </div>
                          )
                        ) : (
                          <span className="text-slate-300 text-xs italic">
                            <p
                              className="flex justify-center text-amber-500 hover:animate-spin"
                              title="مغلق وغير مسند لك"
                            >
                              <Lock size={20} />
                            </p>
                          </span>
                        )}
                      </td>

                      {/* Notes */}
                      <td
                        className={`border border-slate-300 p-0 align-middle ${!canEdit ? "bg-slate-100/90" : ""} ${daySeparation}`}
                      >
                        {cell ? (
                          canEdit && enableInlineEdit ? (
                            <div>
                              <input
                                type="text"
                                value={getCellValue(cell, "notes")}
                                onChange={(e) =>
                                  handleInputChange(
                                    cell._id,
                                    "notes",
                                    e.target.value,
                                  )
                                }
                                placeholder="ملاحظات..."
                                className="w-full min-h-23 px-3 py-3 text-xs text-slate-900 bg-white border-0 rounded-none focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:bg-amber-50/20 transition-all"
                              />
                            </div>
                          ) : cell.notes ? (
                            <p className="text-xs text-amber-900 bg-amber-50 p-1.5 rounded border border-amber-200 font-medium">
                              {cell.notes}
                            </p>
                          ) : (
                            <span className="text-slate-300 text-xs italic">
                              —
                            </span>
                          )
                        ) : (
                          <span className="text-slate-300 text-xs italic">
                            <p
                              className="flex justify-center text-amber-500 hover:animate-spin"
                              title="مغلق وغير مسند لك"
                            >
                              <Lock size={20} />
                            </p>
                          </span>
                        )}
                      </td>

                      {/* Auto-save status */}
                      <td
                        className={`border border-slate-300 p-2 text-center align-middle no-export no-print ${daySeparation}`}
                      >
                        {cell ? (
                          <div className="flex flex-col items-center gap-1.5">
                            <span
                              className="text-[10px] font-bold"
                              aria-live="polite"
                            >
                              {isSaving ? (
                                <span className="text-blue-700">⏳ حفظ...</span>
                              ) : isDirty ? (
                                <span className="text-amber-700">
                                  ● تلقائيًا
                                </span>
                              ) : isSaved ? (
                                <span className="text-emerald-700">
                                  ✓ محفوظ
                                </span>
                              ) : (
                                <span className="text-slate-400">محفوظ</span>
                              )}
                            </span>
                            {cell.className && canEdit && (
                              <button
                                type="button"
                                disabled={bulkSaving}
                                onClick={() =>
                                  handleCopyClassData(cell, day, period)
                                }
                                className="no-print inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-black text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
                                title="نسخ كل بيانات الفصل للفصول من نفس الفئة"
                              >
                                <span aria-hidden="true">⧉</span>
                                <span className="text-[10px] text-nowrap">
                                  {bulkSaving ? "جارٍ النسخ" : "نسخ للفئة"}
                                </span>
                              </button>
                            )}
                            {isSuperAdmin && onEditCell && (
                              <button
                                type="button"
                                onClick={() =>
                                  onEditCell(
                                    cell,
                                    day,
                                    period,
                                    cell.className || singleSelectedClass,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-black text-white shadow-sm transition hover:bg-blue-700"
                                title="تعديل المادة والمدرس والفصل والقاعة"
                              >
                                <span>✎</span>
                                <span>تعديل</span>
                              </button>
                            )}
                          </div>
                        ) : isSuperAdmin && onEditCell ? (
                          <button
                            type="button"
                            onClick={() =>
                              onEditCell(null, day, period, singleSelectedClass)
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-black text-white shadow-sm transition hover:bg-blue-700"
                            title="إضافة حصة وتحديد المادة والمدرس والفصل"
                          >
                            <span>＋</span>
                            <span>إضافة</span>
                          </button>
                        ) : (
                          <p
                            className="flex justify-center text-amber-500 hover:animate-spin"
                            title="مغلق وغير مسند لك"
                          >
                            <Lock size={20} />
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3) Table Footer Signatures (For Official Print) */}
      <div className="mt-8 pt-5 border-t-2 border-slate-900/80 grid grid-cols-2 md:grid-cols-3 gap-4 text-center text-xs text-slate-700 font-semibold">
        <div>
          <p className="text-slate-500 font-normal mb-6">وكيل المدرسة</p>
          <p className="font-bold text-slate-900">
            {settings?.academicAdvisorName || "أ. فهد الشمري"}
          </p>
        </div>
        <div className="hidden md:block">
          <p className="text-slate-500 font-normal mb-6">ختم المدرسة الرسمي</p>
          <div className="w-16 h-16 border-2 border-dashed border-slate-300 rounded-full mx-auto" />
        </div>
        <div>
          <p className="text-slate-500 font-normal mb-6">مدير المدرسة</p>
          <p className="font-bold text-slate-900">
            {settings?.principalName || "أ. عبدالعزيز الراجحي"}
          </p>
        </div>
      </div>

      <CopyClassDataModal
        isOpen={Boolean(copyModalCell)}
        onClose={() => setCopyModalCell(null)}
        sourceCell={copyModalCell}
        schedules={schedules}
        localEdits={localEdits}
        daysList={daysList}
        onBulkSave={onBulkSave}
        onLocalEditsCleared={(clearedIds) => {
          setLocalEdits((prev) => {
            const next = { ...prev };
            clearedIds.forEach((id) => delete next[id]);
            return next;
          });
        }}
      />
    </div>
  );
}
