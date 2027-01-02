// GitHub attributes each contribution to a calendar date. Use UTC date
// arithmetic so that a local timezone or daylight saving can't shift a cell.
export function activitySummary(start: string, counts: number[]) {
  const range = (from: string, to: string, separator: string) =>
    from + separator + (from.slice(0, 4) === to.slice(0, 4) ? to.slice(5) : to);
  const days = counts.map((count, i) => {
    const date = new Date(Date.parse(start) + i * 86400000);
    const label = date.toISOString().slice(0, 10);
    return {
      label,
      month: label.slice(0, 7),
      weekday: date.getUTCDay(),
      count,
      level:
        count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 12 ? 3 : 4,
    };
  });
  const months: { month: string; count: number }[] = [];
  const weekdays = Array<number>(7).fill(0);
  let total = 0,
    active = 0,
    run = 0,
    longest = 0,
    streakEnd = 0;
  for (const [i, day] of days.entries()) {
    total += day.count;
    if (months.at(-1)?.month !== day.month)
      months.push({ month: day.month, count: 0 });
    months[months.length - 1].count += day.count;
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
  const weeks = [];
  for (let i = 0; i < days.length;) {
    const offset = days[i].weekday;
    const group = days.slice(i, i + 7 - offset);
    weeks.push({
      offset,
      group,
      month: group[0].month,
      sum: group.reduce((n, d) => n + d.count, 0),
      range: range(group[0].label, group[group.length - 1].label, " – "),
    });
    i += group.length;
  }
  return {
    weeks,
    runStart: longest ? streakEnd - longest + 1 : 0,
    days,
    months,
    weekdays,
    total,
    active,
    longest,
    streak: longest
      ? range(days[streakEnd - longest + 1].label, days[streakEnd].label, " → ")
      : "—",
    peakMonth: months.reduce((best, m) => (m.count > best.count ? m : best)),
    peakWeekday: weekdays.indexOf(Math.max(...weekdays)),
  };
}
