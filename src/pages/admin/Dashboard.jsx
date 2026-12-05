// ============ DASHBOARD PAGE ============
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { LayoutDashboard, Users, Calendar, Clock, AlertTriangle, Search, ChevronDown, Download, Filter, MessageSquare, Briefcase, TrendingUp, X, MapPin, Phone, Mail, User, Info, Loader2 } from 'lucide-react';
import { getDisplayableImageUrl } from '../../utils/imageUtils';
import {
  displayPercent, readScoreTaskIndex, scoreDateInput, scoreDetailRows, scorePercent,
  scorePeriod, scorePeriodLabel, scorePersonKey, scoreRange, scoreWeeks,
} from '../../utils/scorePeriods';
import {
  getTopScorers,
  getLowestScorers,
  getEmployeesByPendingTasks,
  departments,
  getWeeklyCommitmentComparison,
} from "../../data/mockData";
import EmployeesTable from "../../components/tables/EmployeesTable";
import HalfCircleChart from "../../components/charts/HalfCircleChart";
import HorizontalBarChart from "../../components/charts/HorizontalBarChart";
import VerticalBarChart from "../../components/charts/VerticalBarChart";
import DashboardHeader from "./components/DashboardHeader";
import EmployeeListSection from "./components/EmployeeListSection";
import UserDetailsModal from "./components/UserDetailsModal";
import ChartsGrid from "./components/ChartsGrid";
import DepartmentScoreChart from "../../components/charts/DepartmentScoreChart";
import { useAuth } from "../../contexts/AuthContext";

const weeklyColumns = {
  target: "Weekly Target",
  actualWork: "Total Achievement",
  weeklyDone: "Overall Score",
  weeklyOnTime: "% Work Not Done",
  totalWork: "% Work Not Done On Time",
  weekPending: "All Pending Till Week End",
  allPending: "Weekly Tasks Not Done",
  workDoneOnTime: "Done On Time",
  workNotDoneOnTime: "Done Late",
};

const periodInputClass = "rounded border border-gray-300 px-3 py-2";


const getCurrentWeek = () => {
  const today = new Date();
  const startOfWeek = new Date(today);
  const day = today.getDay() || 7; // Make Sunday 7
  startOfWeek.setDate(today.getDate() - day + 1); // Set to Monday

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 5);

  return {
    start: startOfWeek.toISOString().split("T")[0],
    end: endOfWeek.toISOString().split("T")[0],
  };
};


// DateAssignmentToolbar removed as dates are now extracted from sheet data during submission.

const AdminDashboard = () => {
  const { user } = useAuth();
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  // Dashboard Logic
  const [periodMode, setPeriodMode] = useState("week");
  const [periodOverride, setPeriodOverride] = useState(null);
  const [periodError, setPeriodError] = useState("");
  const [taskIndex, setTaskIndex] = useState(null);

  // New State for Sheet Data
  const [loading, setLoading] = useState(true);
  const [baseEmployees, setSheetEmployees] = useState([]);
  const [baseDepartmentScores, setDepartmentScores] = useState([]);
  const [dataSheetRows, setDataSheetRows] = useState([]);
  const [dataSheetDateRange, setDataSheetDateRange] = useState({ fromDate: "", toDate: "" });
  const defaultPeriod = useMemo(() => taskIndex && ({
    from: taskIndex.from, through: taskIndex.through,
  }), [taskIndex]);
  const selectedPeriod = periodOverride ?? defaultPeriod;
  const weeks = useMemo(() => scoreWeeks(taskIndex), [taskIndex]);
  const periodPeople = useMemo(() => scorePeriod(taskIndex, selectedPeriod), [taskIndex, selectedPeriod]);
  const activeDates = selectedPeriod
    ? { fromDate: scoreDateInput(selectedPeriod.from), toDate: scoreDateInput(selectedPeriod.through) }
    : dataSheetDateRange;
  const sheetEmployees = useMemo(() => {
    if (!selectedPeriod) return baseEmployees;
    return baseEmployees.map(employee => {
      const {
        target = 0, done = 0, onTime = 0, late = 0, backlog = 0, delegationTarget = 0, delegationDone = 0,
      } = periodPeople.get(scorePersonKey(employee.name)) ?? {};
      const score = scorePercent(done - delegationDone, target - delegationTarget) * 0.7 +
        scorePercent(delegationDone, delegationTarget) * 0.3;
      return {
        ...employee,
        startDate: scoreDateInput(selectedPeriod.from),
        endDate: scoreDateInput(selectedPeriod.through),
        target, actualWorkDone: done, score: displayPercent(score), weeklyWorkDone: displayPercent(score),
        weeklyWorkDoneOnTime: displayPercent(scorePercent(target - done, target)),
        totalWorkDone: displayPercent(scorePercent(late, target)),
        weekPending: backlog, allPendingTillDate: target - done, workDoneOnTime: onTime,
        workNotDoneOnTime: late,
      };
    });
  }, [baseEmployees, periodPeople, selectedPeriod]);
  const departmentScores = useMemo(() => {
    if (!selectedPeriod) return baseDepartmentScores;
    const departments = new Map();
    for (const employee of sheetEmployees) {
      const department = employee.department;
      const totals = periodPeople.get(scorePersonKey(employee.name));
      if (!department || !totals) continue;
      if (!departments.has(department)) departments.set(department, { target: 0, done: 0, late: 0, backlog: 0 });
      const group = departments.get(department);
      group.target += totals.target;
      group.done += totals.done;
      group.late += totals.late;
      group.backlog += totals.backlog;
    }
    return [...departments.entries()].map(([name, totals]) => ({
      name, workNotDonePct: -scorePercent(totals.target - totals.done, totals.target),
      notDoneOnTimePct: -scorePercent(totals.late, totals.target), pendingWorks: totals.backlog,
    }));
  }, [baseDepartmentScores, periodPeople, selectedPeriod, sheetEmployees]);

  // Dynamic Column Labels
  const [savedColumnLabels, setColumnLabels] = useState({
    name: "Name",
    designation: "Designation",
    ...weeklyColumns,
  });
  const columnLabels = periodMode === "week" ? savedColumnLabels : {
    ...savedColumnLabels,
    target: periodMode === "day" ? "Daily Target" : "Period Target",
    weekPending: "All Pending Till Period End",
    allPending: "Tasks Not Done",
  };

  // Column Visibility State
  const ALL_COLUMNS = [

    { key: "name", label: columnLabels.name },
    { key: "designation", label: columnLabels.designation },
    { key: "target", label: columnLabels.target },
    { key: "actualWork", label: columnLabels.actualWork },
    { key: "weeklyDone", label: columnLabels.weeklyDone },
    { key: "weeklyOnTime", label: columnLabels.weeklyOnTime },
    { key: "totalWork", label: columnLabels.totalWork },
    { key: "weekPending", label: columnLabels.weekPending },
    { key: "allPending", label: columnLabels.allPending },
    { key: "workDoneOnTime", label: columnLabels.workDoneOnTime },
    { key: "workNotDoneOnTime", label: columnLabels.workNotDoneOnTime },
    { key: "lastWeekCommitment", label: "Last Week Commitment" },
    { key: "nextWeekCommitment", label: columnLabels.nextWeekCommitment },
  ];

  const [showColumnFilter, setShowColumnFilter] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const initial = {};
    ALL_COLUMNS.forEach(col => initial[col.key] = true);
    return initial;
  });

  const toggleColumn = (key) => {
    setVisibleColumns(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const toggleAllColumns = (e) => {
    const isChecked = e.target.checked;
    const newVisibility = {};
    ALL_COLUMNS.forEach(col => newVisibility[col.key] = isChecked);
    setVisibleColumns(newVisibility);
  };

  const [selectAll, setSelectAll] = useState(false);
  const [employeeCommitments, setEmployeeCommitments] = useState({});
  const [expandedEmployee, setExpandedEmployee] = useState(null);
  const [filterName, setFilterName] = useState("");
  const [filterDepartment, setFilterDepartment] = useState("");
  const [filterHR, setFilterHR] = useState("");
  const [selectedUserDetails, setSelectedUserDetails] = useState(null);

  // Lock body scroll when popup is open
  useEffect(() => {
    if (selectedUserDetails) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [selectedUserDetails]);
  const [activeDrillDown, setActiveDrillDown] = useState(null);

  // New State for Data Editing
  const [editableData, setEditableData] = useState({});
  const [mainSubmitting, setMainSubmitting] = useState(false);
  const [whatsappSubmitting, setWhatsappSubmitting] = useState(false);
  const [archivedMap, setArchivedMap] = useState({});

  // Reset editable data when selection changes
  useEffect(() => {
    if (selectedEmployees.length === 0) {
      setEditableData({});
    }
  }, [selectedEmployees]);

  // Handle Edit functionalities
  const handleInputChange = (employeeId, field, value) => {
    // Number validation (Skip for Commitment field which allows text)
    if (field !== "nextWeekCommitment" && value && !/^\d*$/.test(value)) return;

    setEditableData(prev => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        [field]: value
      }
    }));
  };

  const handleCheckboxChange = (employeeId) => {
    const alreadySelected = selectedEmployees.includes(employeeId);
    const emp = sheetEmployees.find(e => e.id === employeeId);
    if (!emp) return;

    // SELECT
    if (!alreadySelected) {
      const existing = archivedMap[emp.name];

      if (existing) {
        setEditableData(prev => ({
          ...prev,
          [employeeId]: existing.values
        }));
      } else {
        setEditableData(prev => ({
          ...prev,
          [employeeId]: {
            nextWeekPlannedNotDone: "",
            nextWeekPlannedNotDoneOnTime: "",
            nextWeekCommitment: ""
          }
        }));
      }
    }
    // UNSELECT
    else {
      setEditableData(prev => {
        const copy = { ...prev };
        delete copy[employeeId];
        return copy;
      });
    }

    handleEmployeeSelect(employeeId);
  };

  // Fetch Data from Google Sheet
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const scriptUrl = import.meta.env.VITE_APPS_SCRIPT_URL;
        if (!scriptUrl) {
          console.error("VITE_APPS_SCRIPT_URL not set");
          setLoading(false);
          return;
        }

        // Fetch sheets
        const getSheetUrl = (sheetName) => import.meta.env.DEV
          ? `/apps-script?sheet=${encodeURIComponent(sheetName)}`
          : `${scriptUrl}?sheet=${encodeURIComponent(sheetName)}`;
        const taskIndexRequest = fetch(getSheetUrl("MIS Score Tasks"))
          .then(response => response.json()).then(readScoreTaskIndex).catch(error => {
            console.error("Could not load the MIS task index", error);
            return null;
          });
        const [recordsResponse, archivedResponse, masterResponse, dataResponse, deptScoreResponse, index] = await Promise.all([
          fetch(getSheetUrl("For Records")),
          fetch(getSheetUrl("Archived")),
          fetch(getSheetUrl("Master")),
          fetch(getSheetUrl("Data")),
          fetch(getSheetUrl("Department Score Graph")),
          taskIndexRequest,
        ]);
        setTaskIndex(index);

        const result = await recordsResponse.json();
        const archivedResult = await archivedResponse.json();
        const masterResult = await masterResponse.json();
        const dataResult = await dataResponse.json();
        const deptScoreResult = await deptScoreResponse.json();

        // Store Data sheet rows (skip header row)
        if (dataResult.success && Array.isArray(dataResult.data)) {
          setDataSheetRows(dataResult.data.slice(1));
          // Column V (index 21) and W (index 22) in header row contain global date range
          const headerRow = dataResult.data[0] || [];
          const globalFromDate = headerRow[21] ? String(headerRow[21]).trim() : "";
          const globalToDate = headerRow[22] ? String(headerRow[22]).trim() : "";
          setDataSheetDateRange({ fromDate: globalFromDate, toDate: globalToDate });
          console.log("[Data Sheet] Global Date Range from header → V:", globalFromDate, "W:", globalToDate);
        }

        // Store Department Scores
        if (deptScoreResult.success && Array.isArray(deptScoreResult.data)) {
          // Column A: Name (index 0), B: Work Not Done % (index 1), C: Not Done On Time % (index 2), D: Pending (index 3)
          const parsedDeptScores = deptScoreResult.data.slice(1)
            .filter(row => row[0]) // Filter out empty names
            .map(row => ({
              name: row[0],
              workNotDonePct: parseFloat(row[1]) || 0,
              notDoneOnTimePct: parseFloat(row[2]) || 0,
              pendingWorks: parseInt(row[3]) || 0
            }));
          setDepartmentScores(parsedDeptScores);
        }

        // Build image and designation maps from Master sheet (Column A: Name, Column D: Designation, Column E: Image, Column J: Reported By)
        const imageMap = {};
        const designationMap = {};
        const departmentMap = {};
        const phoneMap = {};
        const reportedByMap = {};
        if (masterResult.success && Array.isArray(masterResult.data)) {
          masterResult.data.slice(1).forEach(row => {
            const name = row[0] ? String(row[0]).trim().toLowerCase() : "";
            const designation = row[3] ? String(row[3]).trim() : "";
            const imageUrl = row[4];
            const phone = row[1] ? String(row[1]).trim() : ""; // Column B (index 1)
            const reportedBy = row[9] ? String(row[9]).trim().toLowerCase() : "";
            if (name) {
              if (imageUrl) imageMap[name] = imageUrl;
              if (designation) designationMap[name] = designation;
              departmentMap[name] = row[2] || "";
              if (phone) phoneMap[name] = phone;
              if (reportedBy) reportedByMap[name] = reportedBy;
            }
          });
        }

        // Update Dynamic Headers from Archived Sheet
        if (archivedResult.success && archivedResult.data && archivedResult.data[0]) {
          const arcHeaders = archivedResult.data[0];
          setColumnLabels(prev => ({
            ...prev,
            nextWeekPlannedNotDone: arcHeaders[3] || prev.nextWeekPlannedNotDone || "Next Week Planned Work Not Done",
            nextWeekPlannedNotDoneOnTime: arcHeaders[4] || prev.nextWeekPlannedNotDoneOnTime || "Next Week Planned Work Not Done On Time",
            nextWeekCommitment: arcHeaders[5] || prev.nextWeekCommitment || "Next Week Commitment"
          }));
        }

        // Build archived map by NAME (latest entry wins)
        const newArchivedMap = {};
        const currentWeek = getCurrentWeek();

        if (archivedResult.data && Array.isArray(archivedResult.data)) {
          archivedResult.data.slice(1).forEach((row, idx) => {
            const name = row[0];
            const rowStart = row[1];
            const rowEnd = row[2];

            if (!name) return;

            const normalizeDate = (d) => {
              if (!d) return "";
              const dateObj = new Date(d);
              if (isNaN(dateObj)) return d;
              return dateObj.toISOString().split("T")[0];
            };

            const normRowStart = normalizeDate(rowStart);

            if (normRowStart < currentWeek.start || normRowStart > currentWeek.end) {
              return;
            }

            newArchivedMap[name] = {
              rowIndex: idx + 2,
              start: normRowStart,
              end: normalizeDate(rowEnd),
              values: {
                nextWeekPlannedNotDone: row[3]?.toString() || "",
                nextWeekPlannedNotDoneOnTime: row[4]?.toString() || "",
                nextWeekCommitment: row[5]?.toString() || ""
              }
            };
          });
        }

        setArchivedMap(newArchivedMap);

        if (result.success && Array.isArray(result.data)) {
          const headers = result.data[0];

          if (headers) {
            setColumnLabels(prev => ({
              ...prev,
              name: headers[2] || prev.name,
              designation: headers[3] || prev.designation,
              ...weeklyColumns,
            }));
          }

          const parsedData = result.data.slice(2)
            .filter(row => row[2] && String(row[2]).trim() !== "")
            .map((row, index) => {
              const randomId = `emp-${100 + index}`;
              const empName = row[2] || "Unknown";
              const normalizedName = String(empName).trim().toLowerCase();
              const archivedData = newArchivedMap[empName] ? newArchivedMap[empName].values : {};

              const rawImageUrl = imageMap[normalizedName];
              let finalImageUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(empName)}&background=0D8ABC&color=fff&size=128`;

              if (rawImageUrl) {
                const processedUrl = getDisplayableImageUrl(rawImageUrl);
                if (processedUrl) finalImageUrl = processedUrl;
              }

              return {
                id: randomId,
                name: empName,
                startDate: row[12] || "", // Column M (index 12)
                endDate: row[13] || "",   // Column N (index 13)
                designation: designationMap[normalizedName] || "",
                department: departmentMap[normalizedName] || "",
                image: finalImageUrl,

                score: row[5] || 0,       // Column F (index 5) - Weekly Work Done %
                target: row[3] || 0,
                actualWorkDone: row[4] || 0,
                weeklyWorkDone: row[5] || "0%",
                weeklyWorkDoneOnTime: row[6] || "0%",
                totalWorkDone: row[7] || 0,
                weekPending: row[8] || 0,
                allPendingTillDate: row[9] || 0,
                workDoneOnTime: row[10] || 0,
                workNotDoneOnTime: row[11] || 0,

                plannedWorkNotDone: row[14] || 0,
                plannedWorkNotDoneOnTime: row[15] || 0,
                commitment: row[16] || 0,

                nextWeekPlannedWorkNotDone: row[18] || 0,
                nextWeekPlannedWorkNotDoneOnTime: row[19] || 0,
                nextWeekCommitment: row[20] || 0
              };
            });

          const isAdmin = user && (user.role === 'admin' || user.role === 'superadmin');
          const isHod = user && user.role === 'hod';
          const lowerName = (user?.name || "").toLowerCase().trim();
          const lowerId = (user?.id || "").toLowerCase().trim();

          // Filter data based on user permission level (Admin/Superadmin sees all, HOD sees self + reportees, Ordinary User sees self only)
          const finalData = isAdmin
            ? parsedData
            : isHod
            ? parsedData.filter(emp => {
                const empLowerName = emp.name.toLowerCase().trim();
                const empManager = reportedByMap[empLowerName] || "";
                return empLowerName === lowerName || empManager === lowerName || empManager === lowerId;
              })
            : parsedData.filter(emp => {
                const empLowerName = emp.name.toLowerCase().trim();
                return empLowerName === lowerName;
              });

          setSheetEmployees(finalData);
        } else {
          console.error("Failed to load sheet data", result);
        }
      } catch (error) {
        console.error("Error fetching sheet data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("employeeCommitments");
    if (saved) {
      setEmployeeCommitments(JSON.parse(saved));
    }
  }, []);

  // Filter employees
  const filteredEmployees = useMemo(() => {
    return sheetEmployees.filter((emp) => {
      const matchesName = emp.name.toLowerCase().includes(filterName.toLowerCase());
      const matchesDesignation = filterDepartment === "" || emp.designation === filterDepartment;
      return matchesName && matchesDesignation;
    });
  }, [sheetEmployees, filterName, filterDepartment]);

  // Get unique designations
  const uniqueDesignations = useMemo(() => [
    ...new Set(sheetEmployees.map((emp) => emp.designation).filter(Boolean)),
  ], [sheetEmployees]);

  // Statistics - Memoized
  const {
    topScorers,
    topBestPerformers,
    lowestScorers,
    commitmentComparison
  } = useMemo(() => {
    let topScorersList = [];

    if (sheetEmployees.length > 0) {
      const latestDateStr = sheetEmployees.reduce((latest, emp) => {
        if (!emp.endDate) return latest;
        const currentEnd = new Date(emp.endDate);
        if (isNaN(currentEnd)) return latest;
        if (!latest || currentEnd > new Date(latest)) return emp.endDate;
        return latest;
      }, "");

      topScorersList = sheetEmployees
        .filter(emp => emp.endDate === latestDateStr)
        .map(emp => ({
          name: emp.name,
          workDone: parseFloat(emp.actualWorkDone) || 0,  // Column E (index 4)
          totalTasks: parseFloat(emp.target) || 0,        // Column D (index 3)
          donePct: parseFloat(String(emp.weeklyWorkDone || "0").replace('%', '').trim()) || 0, // Column F (index 5)
          onTimePct: parseFloat(String(emp.weeklyWorkDoneOnTime || "0").replace('%', '').trim()) || 0, // Column G (index 6)
          allPending: parseFloat(emp.allPendingTillDate) || 0 // Column J (index 9)
        }))
        .filter(emp => emp.totalTasks > 0) // Exclude if 0 tasks in Column D
        .sort((a, b) => {
          // 1. Primary: Lowest Weekly Done % (Column F)
          if (a.donePct !== b.donePct) {
            return a.donePct - b.donePct;
          }
          // 2. Secondary: Lowest actual task done (Column E)
          if (a.workDone !== b.workDone) {
            return a.workDone - b.workDone;
          }
          // 3. Tertiary (Tie on F & E): Lowest Weekly Done On Time % (Column G)
          if (a.onTimePct !== b.onTimePct) {
            return a.onTimePct - b.onTimePct;
          }
          // 4. Quaternary: Highest All Pending Till Date (Column J)
          if (b.allPending !== a.allPending) {
            return b.allPending - a.allPending; // Higher is worse
          }
          // 5. Quinary: Higher total tasks/target (Column D) makes it worse for the same low performance
          return b.totalTasks - a.totalTasks;
        })
        .slice(0, 5);
    }

    // --- Top 5 Best Performers: most tasks done (Column E), sorted descending ---
    let topBestList = [];
    if (sheetEmployees.length > 0) {
      const latestDateStr = sheetEmployees.reduce((latest, emp) => {
        if (!emp.endDate) return latest;
        const currentEnd = new Date(emp.endDate);
        if (isNaN(currentEnd)) return latest;
        if (!latest || currentEnd > new Date(latest)) return emp.endDate;
        return latest;
      }, "");

      topBestList = sheetEmployees
        .filter(emp => emp.endDate === latestDateStr)
        .map(emp => ({
          name: emp.name,
          workDone: parseFloat(emp.actualWorkDone) || 0,  // Column E (index 4)
          totalTasks: parseFloat(emp.target) || 0,        // Column D (index 3)
          donePct: parseFloat(String(emp.weeklyWorkDone || "0").replace('%', '').trim()) || 0, // Column F (index 5)
          onTimePct: parseFloat(String(emp.weeklyWorkDoneOnTime || "0").replace('%', '').trim()) || 0, // Column G (index 6)
          allPending: parseFloat(emp.allPendingTillDate) || 0 // Column J (index 9)
        }))
        .sort((a, b) => {
          // 1. Primary: Highest Weekly Done % (Column F)
          if (b.donePct !== a.donePct) {
            return b.donePct - a.donePct;
          }
          // 2. Secondary: Highest number of task done (Column E)
          if (b.workDone !== a.workDone) {
            return b.workDone - a.workDone;
          }
          // 3. Tertiary: Highest Weekly Done On Time % (Column G)
          if (b.onTimePct !== a.onTimePct) {
            return b.onTimePct - a.onTimePct;
          }
          // 4. Quaternary: Lowest All Pending Till Date (Column J)
          if (a.allPending !== b.allPending) {
            return a.allPending - b.allPending; // Lower is better
          }
          // 5. Quinary: Higher target (Column D)
          return b.totalTasks - a.totalTasks;
        })
        .slice(0, 5);
    }

    return {
      topScorers: topScorersList.length > 0 ? topScorersList : [],
      topBestPerformers: topBestList.length > 0 ? topBestList : [],
      lowestScorers: getLowestScorers(5),
      commitmentComparison: getWeeklyCommitmentComparison()
    };
  }, [sheetEmployees, columnLabels]);

  const topScorersData = useMemo(() => topScorers.map((emp) => {
    const val = emp.donePct ?? emp.score ?? 0;
    return isNaN(val) ? 0 : val;
  }), [topScorers]);
  const topScorersLabels = useMemo(() => topScorers.map((emp) => emp.name), [topScorers]);
  const topBestData = useMemo(() => topBestPerformers.map(emp => {
    const val = emp.workDone ?? emp.score ?? 0;
    return isNaN(val) ? 0 : val;
  }), [topBestPerformers]);
  const topBestLabels = useMemo(() => topBestPerformers.map(emp => emp.name), [topBestPerformers]);
  const topBestTotalData = useMemo(() => topBestPerformers.map(emp => {
    const val = emp.totalTasks ?? 0;
    return isNaN(val) ? 0 : val;
  }), [topBestPerformers]);
  const lowestScorersData = useMemo(() => lowestScorers.map((emp) => isNaN(emp.score) ? 0 : (emp.score ?? 0)), [lowestScorers]);
  const lowestScorersLabels = useMemo(() => lowestScorers.map((emp) => emp.name), [lowestScorers]);

  // Pending Tasks by User — Column I (weekPending) sorted desc, Column D (target) as total
  const sortedPendingList = useMemo(() => {
    return [...sheetEmployees]
      .map(emp => ({
        name: emp.name,
        pending: parseFloat(emp.weekPending) || 0,
        total: parseFloat(emp.target) || 0
      }))
      .filter(emp => emp.pending > 0)
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 5);
  }, [sheetEmployees]);

  const pendingTasksData = useMemo(() => sortedPendingList.map(emp => emp.pending), [sortedPendingList]);
  const pendingTasksLabels = useMemo(() => sortedPendingList.map(emp => emp.name), [sortedPendingList]);
  const pendingTasksTotalData = useMemo(() => sortedPendingList.map(emp => emp.total), [sortedPendingList]);
  const departmentScoresData = useMemo(() => departmentScores.map((dept) => dept.workNotDonePct), [departmentScores]);
  const departmentScoresLabels = useMemo(() => departmentScores.map((dept) => dept.name), [departmentScores]);
  const departmentScoresNotDoneOnTime = useMemo(() => departmentScores.map((dept) => dept.notDoneOnTimePct), [departmentScores]);
  const departmentScoresPending = useMemo(() => departmentScores.map((dept) => dept.pendingWorks), [departmentScores]);

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedEmployees([]);
    } else {
      setSelectedEmployees(filteredEmployees.map((emp) => emp.id));
    }
    setSelectAll(!selectAll);
  };

  const handleEmployeeSelect = (employeeId) => {
    setSelectedEmployees((prev) => {
      if (prev.includes(employeeId)) {
        return prev.filter((id) => id !== employeeId);
      } else {
        return [...prev, employeeId];
      }
    });
  };

  const handleCommitmentChange = (employeeId, field, value) => {
    if (value === "") {
      setEmployeeCommitments((prev) => ({
        ...prev,
        [employeeId]: {
          ...prev[employeeId],
          [field]: "",
        },
      }));
      return;
    }

    if (field === "commitment") {
      setEmployeeCommitments((prev) => ({
        ...prev,
        [employeeId]: {
          ...prev[employeeId],
          [field]: value,
        },
      }));
    } else {
      const num = parseInt(value);
      if (!isNaN(num)) {
        setEmployeeCommitments((prev) => ({
          ...prev,
          [employeeId]: {
            ...prev[employeeId],
            [field]: num,
          },
        }));
      }
    }
  };

  const handleRowClick = (employee) => {
    const totals = periodPeople.get(scorePersonKey(employee.name));
    const tasks = (totals?.steps || []).map(task => ({ ...task, department: employee.department }));
    setSelectedUserDetails({
      ...employee,
      tasks,
      periodLabel: selectedPeriod ? scorePeriodLabel(selectedPeriod) : "",
      taskError: !taskIndex,
    });
  };

  const handleDrillDown = (task, type, _value, event) => {
    event.stopPropagation();
    setActiveDrillDown({
      taskId: task.taskName,
      type,
      title: "Total Achievement Details",
      periodLabel: selectedPeriod ? scorePeriodLabel(selectedPeriod) : "",
      rows: scoreDetailRows(task.records),
      loading: false,
    });
  };

  const applyPeriod = (period) => {
    setPeriodOverride(period);
    setPeriodError("");
    setActiveDrillDown(null);
    setSelectedUserDetails(null);
  };

  const changePeriodMode = (mode) => {
    setPeriodMode(mode);
    setPeriodError("");
    if (mode === "week") applyPeriod(null);
    if (mode === "day" && selectedPeriod) {
      applyPeriod({ from: selectedPeriod.from, through: selectedPeriod.from });
    }
  };

  const applyDateFilter = (event) => {
    event.preventDefault();
    if (periodMode === "week") return;
    const dates = new FormData(event.currentTarget);
    const period = scoreRange(periodMode, dates.get("from"), dates.get("through"));
    if (period) {
      applyPeriod(period);
    } else {
      setPeriodError(periodMode === "range"
        ? "Choose a From date on or before the To date."
        : "Choose a valid date.");
    }
  };

  const clearFilters = () => {
    setPeriodMode("week");
    applyPeriod(null);
    setFilterName("");
    setFilterDepartment("");
  };

  const handleWhatsAppSubmit = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    console.log("EXECUTION START: handleWhatsAppSubmit");
    if (whatsappSubmitting || mainSubmitting) return;
    
    if (selectedEmployees.length === 0) {
      alert("Please select at least one person.");
      return;
    }

    setWhatsappSubmitting(true);
    try {
      const scriptUrl = import.meta.env.VITE_APPS_SCRIPT_URL;
      const targetSpreadsheetId = "1qlSZ41zJ2vh_7o8LxQJgoWx7c2pEOnf41wmiuL1iup4";
      const whatsappLinks = [];

      for (const id of selectedEmployees) {
        const emp = sheetEmployees.find(e => e.id === id);
        const inputs = editableData[id] || {};

        const row = [
          "", // Column A
          emp.name,
          emp.target,
          emp.actualWorkDone,
          emp.weeklyWorkDone,
          emp.weeklyWorkDoneOnTime,
          emp.totalWorkDone,
          emp.weekPending,
          emp.allPendingTillDate,
          emp.plannedWorkNotDone,
          emp.plannedWorkNotDoneOnTime,
          emp.commitment,
          inputs.nextWeekPlannedNotDone || emp.nextWeekPlannedWorkNotDone || 0,
          inputs.nextWeekPlannedNotDoneOnTime || emp.nextWeekPlannedWorkNotDoneOnTime || 0,
          inputs.nextWeekCommitment || emp.nextWeekCommitment || 0
        ];

        const payload = {
          action: "insert",
          spreadsheetId: targetSpreadsheetId,
          sheetName: "For Whatsapp",
          rowData: JSON.stringify(row)
        };

        const response = await fetch(scriptUrl, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(payload)
        });

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        try {
          const result = await response.json();
          if (result && !result.success) throw new Error(result.error || "Failed to submit");
        } catch (e) {
          console.warn("JSON parse failed (CORS), assuming success.");
        }

        const message = `📊 *MIS Weekly Performance Report*

👋 Hello ${emp.name},

Here is your performance summary:

📌 Target: ${emp.target}  
✅ Actual Work Done: ${emp.actualWorkDone}  
📈 % Weekly Not Done: ${emp.weeklyWorkDone}%  
⏱ Weekly On Time Not Done %: ${emp.weeklyWorkDoneOnTime}%  

📊 Total Work Done: ${emp.totalWorkDone}  
📉 Week Pending: ${emp.weekPending}  
🚨 All Pending Till Date: ${emp.allPendingTillDate}  

Please review your performance and ensure timely completion of pending tasks.

Best regards,
VSNAPU.`;

        const phone = emp.email || "";
        const cleanPhone = phone.replace(/\D/g, "");
        if (cleanPhone) {
          whatsappLinks.push(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`);
        }
      }

      alert("Data submitted to WhatsApp sheet successfully! ✅");
      whatsappLinks.forEach(link => window.open(link, "_blank"));

    } catch (error) {
      console.error("WhatsApp Error:", error);
      alert(`Error: ${error.message}`);
    } finally {
      setWhatsappSubmitting(false);
      console.log("EXECUTION END: handleWhatsAppSubmit");
    }
  };

  const handleMainSubmit = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    console.log("EXECUTION START: handleMainSubmit");
    if (whatsappSubmitting || mainSubmitting) return;

    if (selectedEmployees.length === 0) {
      alert("Please select at least one person.");
      return;
    }

    setMainSubmitting(true);
    try {
      const scriptUrl = import.meta.env.VITE_APPS_SCRIPT_URL;

      for (const id of selectedEmployees) {
        const emp = sheetEmployees.find(e => e.id === id);
        const inputs = editableData[id] || {};

        const row = [
          emp.name,
          emp.startDate,
          emp.endDate,
          inputs.nextWeekPlannedNotDone || "",
          inputs.nextWeekPlannedNotDoneOnTime || "",
          inputs.nextWeekCommitment || ""
        ];

        const existing = archivedMap[emp.name];
        const payload = existing
          ? { action: "update", sheetName: "Archived", rowIndex: existing.rowIndex, rowData: JSON.stringify(row) }
          : { action: "insert", sheetName: "Archived", rowData: JSON.stringify(row) };

        const response = await fetch(scriptUrl, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(payload)
        });

        const result = await response.json();
        if (!result.success) throw new Error(result.error || "Failed to save row");
      }

      alert("Saved successfully ✅");
      setSelectedEmployees([]);
      setEditableData({});
      setSelectAll(false);
    } catch (error) {
      console.error("Main Submit Error:", error);
      alert(`Error: ${error.message}`);
    } finally {
      setMainSubmitting(false);
      console.log("EXECUTION END: handleMainSubmit");
    }
  };

  return (
    <div className="space-y-4 lg:space-y-6 p-2 md:p-4">
      {/* Header */}
      <DashboardHeader
        user={user}
        ALL_COLUMNS={ALL_COLUMNS}
        visibleColumns={visibleColumns}
        filteredEmployees={filteredEmployees}
        employeeCommitments={employeeCommitments}
        topWorstPerformers={topScorers}
        topBestPerformers={topBestPerformers}
        pendingTasks={sortedPendingList}
        departmentScores={departmentScores}
        dataSheetRows={dataSheetRows}
        dataSheetDateRange={activeDates}
      />

      <form aria-label="Score filters" className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3"
        onSubmit={applyDateFilter} onInput={() => periodError && setPeriodError("")}>
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor="score-period-mode">View scores by</label>
          <select id="score-period-mode" className={periodInputClass} value={periodMode} disabled={!taskIndex}
            onChange={event => changePeriodMode(event.target.value)}>
            <option value="week">Week</option>
            <option value="day">Day</option>
            <option value="range">Date range</option>
          </select>
        </div>
        {periodMode === "week" ? (
          <div className="flex flex-col gap-1 text-sm font-medium">
            <label htmlFor="score-week">Reporting week</label>
            <select id="score-week" className={periodInputClass} disabled={!taskIndex}
              value={periodOverride ? String(periodOverride.from) : ""}
              onChange={event => applyPeriod(weeks.find(week => String(week.from) === event.target.value) ?? null)}>
              <option value="">{defaultPeriod ? scorePeriodLabel(defaultPeriod) + " (default)" : "Default period"}</option>
              {weeks.map(week => <option value={week.from} key={week.from}>{scorePeriodLabel(week)}</option>)}
            </select>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {periodMode === "day" ? "Date" : "From"}
              <input type="date" name="from" required className={periodInputClass}
                key={periodMode + activeDates.fromDate} defaultValue={activeDates.fromDate}
                aria-invalid={Boolean(periodError)} />
            </label>
            {periodMode === "range" && (
              <label className="flex flex-col gap-1 text-sm font-medium">
                To
                <input type="date" name="through" required className={periodInputClass}
                  key={activeDates.toDate} defaultValue={activeDates.toDate}
                  aria-invalid={Boolean(periodError)} />
              </label>
            )}
            <button type="submit"
              className="rounded bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800">
              {periodMode === "day" ? "Apply date" : "Apply range"}
            </button>
          </>
        )}
        <button type="button" onClick={clearFilters}
          className="rounded border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Clear filters
        </button>
        {selectedPeriod && <p className="pb-2 text-sm text-gray-600" role="status">{scorePeriodLabel(selectedPeriod)}</p>}
        {periodError && <p className="w-full text-sm text-red-700" role="alert">{periodError}</p>}
        {!loading && !taskIndex && <p className="pb-2 text-sm text-red-700" role="alert">Task records could not load. Refresh the page to retry.</p>}
      </form>

      {/* Employee List */}
      <EmployeeListSection
        user={user}
        ALL_COLUMNS={ALL_COLUMNS}
        visibleColumns={visibleColumns}
        showColumnFilter={showColumnFilter}
        setShowColumnFilter={setShowColumnFilter}
        toggleColumn={toggleColumn}
        toggleAllColumns={toggleAllColumns}
        columnLabels={columnLabels}
        filterName={filterName}
        setFilterName={setFilterName}
        filterDepartment={filterDepartment}
        setFilterDepartment={setFilterDepartment}
        uniqueDesignations={uniqueDesignations}
        onMainSubmit={handleMainSubmit}
        onWhatsAppSubmit={handleWhatsAppSubmit}
        selectedEmployees={selectedEmployees}
        mainSubmitting={mainSubmitting}
        whatsappSubmitting={whatsappSubmitting}
        loading={loading}
        filteredEmployees={filteredEmployees}
        selectAll={selectAll}
        handleSelectAll={handleSelectAll}
        handleCheckboxChange={handleCheckboxChange}
        handleEmployeeSelect={handleEmployeeSelect}
        handleRowClick={handleRowClick}
        editableData={editableData}
        handleInputChange={handleInputChange}
        expandedEmployee={expandedEmployee}
        setExpandedEmployee={setExpandedEmployee}
        employeeCommitments={employeeCommitments}
        handleCommitmentChange={handleCommitmentChange}
      />

      {/* Modals (User Details + Drill Down) */}
      <UserDetailsModal
        selectedUserDetails={selectedUserDetails}
        setSelectedUserDetails={setSelectedUserDetails}
        activeDrillDown={activeDrillDown}
        setActiveDrillDown={setActiveDrillDown}
        handleDrillDown={handleDrillDown}
      />

      {/* Charts */}
      <ChartsGrid
        user={user}
        loading={loading}
        topScorersData={topScorersData}
        topScorersLabels={topScorersLabels}
        pendingTasksData={pendingTasksData}
        pendingTasksLabels={pendingTasksLabels}
        pendingTasksTotalData={pendingTasksTotalData}
        topBestData={topBestData}
        topBestLabels={topBestLabels}
        topBestTotalData={topBestTotalData}
      />

      {/* Department Scores - Admin Only */}
      {(user?.role === 'admin' || user?.role === 'superadmin') && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 md:p-6 lg:p-8 mt-6">
          <h2 className="text-sm md:text-base font-bold text-gray-800 flex items-center gap-2 mb-6">
            <div className="w-1.5 h-6 bg-purple-500 rounded-full" />
            Department Scores
          </h2>
          <div className="h-[400px] md:h-[500px]">
            <DepartmentScoreChart
              labels={departmentScoresLabels}
              pendingData={departmentScoresPending}
              notDoneData={departmentScoresData}
              notDoneOnTimeData={departmentScoresNotDoneOnTime}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
