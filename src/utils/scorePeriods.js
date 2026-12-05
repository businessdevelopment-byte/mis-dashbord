export const SECONDS_PER_DAY = 86400;
const epoch = Date.UTC(1899, 11, 30);
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const timestampFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

export const scorePersonKey = value => String(value ?? '').trim().normalize('NFKC').toLowerCase();
export const scorePercent = (numerator, denominator) => denominator ? numerator / denominator * 100 : 0;
export const displayPercent = value => value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + '%';

export function scoreDateInput(day) {
  return new Date(epoch + day * SECONDS_PER_DAY * 1000).toISOString().slice(0, 10);
}

function scoreDay(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const day = (Date.parse(date + 'T00:00:00Z') - epoch) / (SECONDS_PER_DAY * 1000);
  return Number.isInteger(day) && scoreDateInput(day) === date ? day : null;
}

function mondayOf(day) {
  const weekday = new Date(epoch + day * SECONDS_PER_DAY * 1000).getUTCDay();
  return day - (weekday + 6) % 7;
}

export function scoreRange(mode, fromDate, throughDate) {
  const from = scoreDay(fromDate);
  if (from === null) return null;
  if (mode === 'day') return { from, through: from };
  if (mode !== 'range') return null;
  const through = scoreDay(throughDate);
  return through !== null && through >= from ? { from, through } : null;
}

export function scoreWeeks(index) {
  if (!index) return [];
  let oldest = Math.min(index.from, index.today);
  for (const { records } of index.groups) {
    for (const [, planned] of records) {
      const day = Math.floor(planned / SECONDS_PER_DAY);
      if (day > 36000 && day < oldest) oldest = day;
    }
  }
  const weeks = [];
  const firstWeek = mondayOf(oldest);
  for (let from = mondayOf(index.today); from >= firstWeek; from -= 7) {
    const through = from + 6;
    if (from !== index.from || through !== index.through) weeks.push({ from, through });
  }
  return weeks;
}

export function scorePeriodLabel({ from, through }) {
  const render = day => dateFormat.format(new Date(epoch + day * SECONDS_PER_DAY * 1000));
  return from === through ? render(from) : render(from) + ' – ' + render(through);
}

export function readScoreTaskIndex(result) {
  if (!result?.success || !Array.isArray(result.data)) throw new Error('Score task records are unavailable.');
  const [header, ...rows] = result.data;
  if (header?.[0] !== 'mis-score-tasks-v1') throw new Error('Unexpected score task format.');
  const [from, through, today] = header.slice(1, 4).map(Number);
  if (![from, through, today].every(day => Number.isInteger(day) && day > 36000) || through < from) {
    throw new Error('The scoring period is invalid.');
  }
  const groups = new Map();
  for (const [id, person, fms, step, kind, configured, chunk] of rows) {
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, { id, person, fms, step, kind, configured: Number(configured) === 1, records: [] });
    const records = JSON.parse(chunk);
    if (!Array.isArray(records) || records.some(row => !Array.isArray(row) || !Number.isSafeInteger(row[1]) ||
      (row[2] !== null && !Number.isSafeInteger(row[2])))) throw new Error('A score task record is invalid.');
    for (const row of records) groups.get(id).records.push(row);
  }
  return { from, through, today, groups: [...groups.values()] };
}

function recordStatus(planned, actual) {
  if (actual === null) return 'pending';
  const onTime = planned % SECONDS_PER_DAY === 0
    ? Math.floor(actual / SECONDS_PER_DAY) <= planned / SECONDS_PER_DAY
    : actual <= planned;
  return onTime ? 'ontime' : 'delay';
}

export function scorePeriod(index, range) {
  const people = new Map();
  if (!index || !range) return people;
  for (const group of index.groups) {
    const key = scorePersonKey(group.person);
    if (!people.has(key)) people.set(key, {
      target: 0, done: 0, onTime: 0, late: 0, backlog: 0,
      delegationTarget: 0, delegationDone: 0, steps: [],
    });
    const person = people.get(key);
    const records = [];
    let done = 0, onTime = 0, backlog = 0;
    for (const record of group.records) {
      const [, planned, actual] = record;
      const plannedDay = Math.floor(planned / SECONDS_PER_DAY);
      const actualDay = actual === null ? null : Math.floor(actual / SECONDS_PER_DAY);
      if (group.kind === 'FMS'
        ? plannedDay <= range.through && (actualDay === null || actualDay > range.through)
        : actualDay === null) backlog++;
      if (plannedDay < range.from || plannedDay > range.through) continue;
      records.push(record);
      if (actual !== null) {
        done++;
        if (recordStatus(planned, actual) === 'ontime') onTime++;
      }
    }
    const target = records.length, late = done - onTime;
    person.target += target;
    person.done += done;
    person.onTime += onTime;
    person.late += late;
    person.backlog += backlog;
    if (group.kind === 'Delegation') {
      person.delegationTarget += target;
      person.delegationDone += done;
    }
    if (group.configured || target) person.steps.push({
      id: group.id, fmsName: group.fms, taskName: group.step, kind: group.kind, target,
      totalAchievement: done, workNotDone: scorePercent(target - done, target),
      workNotDoneOnTime: scorePercent(late, target), allPendingTillDate: target - done, records,
    });
  }
  return people;
}

export function scoreDetailRows(records) {
  const timestamp = value => (value % SECONDS_PER_DAY ? timestampFormat : dateFormat)
    .format(new Date(epoch + value * 1000));
  return records.slice().sort((a, b) => a[1] - b[1]).map(([taskName, planned, actual]) => {
    const status = recordStatus(planned, actual);
    const deadline = planned % SECONDS_PER_DAY === 0 ? planned + SECONDS_PER_DAY - 1 : planned;
    const diff = status === 'delay' ? Math.max(0, actual - deadline) : 0;
    const delay = diff ? [Math.floor(diff / 3600), Math.floor(diff / 60) % 60, diff % 60]
      .map(part => String(part).padStart(2, '0')).join(':') : '';
    return { taskName, status, planned: timestamp(planned), actual: actual === null ? '' : timestamp(actual), delay };
  });
}

export function filterScoreDetails(rows, status) {
  if (status === 'all') return rows;
  if (status === 'done') return rows.filter(row => row.status !== 'pending');
  return rows.filter(row => row.status === status);
}
