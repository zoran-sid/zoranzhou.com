// GitHub attributes each contribution to a calendar date. Use UTC date
// arithmetic so that a local timezone or daylight saving can't shift a cell.
export function activitySummary(start: string, counts: number[]) {
  const days = counts.map((count, i) => {
    const date = new Date(Date.parse(start) + i * 86400000);
    return {
      label: date.toISOString().slice(5, 10),
      month: date.getUTCMonth(),
      weekday: date.getUTCDay(),
      count,
      level:
        count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 12 ? 3 : 4,
    };
  });
  const months = Array<number>(12).fill(0);
  const weekdays = Array<number>(7).fill(0);
  let total = 0,
    active = 0,
    run = 0,
    longest = 0,
    streakEnd = 0;
  for (const [i, day] of days.entries()) {
    total += day.count;
    months[day.month] += day.count;
    weekdays[day.weekday] += day.count;
    if (day.count) {
      active++;
      run++;
      if (run > longest) {
        longest = run;
        streakEnd = i;
      }
    } else run = 0;
  }
  const year = Number(start.slice(0, 4));
  const columns = Math.ceil(
    ((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000 +
      new Date(Date.UTC(year, 0, 1)).getUTCDay()) /
      7,
  );
  const weeks = [];
  for (let i = 0; i < days.length;) {
    const offset = days[i].weekday;
    const group = days.slice(i, i + 7 - offset);
    weeks.push({
      offset,
      group,
      month: group[0].month,
      sum: group.reduce((n, d) => n + d.count, 0),
      range: group[0].label + " – " + group[group.length - 1].label,
    });
    i += group.length;
  }
  return {
    weeks,
    columns,
    runStart: longest ? streakEnd - longest + 1 : 0,
    days,
    months,
    weekdays,
    total,
    active,
    longest,
    streak: longest
      ? days[streakEnd - longest + 1].label + " → " + days[streakEnd].label
      : "—",
    peakMonth: months.indexOf(Math.max(...months)),
    peakWeekday: weekdays.indexOf(Math.max(...weekdays)),
  };
}
