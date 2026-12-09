// Status line for Claude Code: model, context used, and plan usage (5 h and weekly)
// with a pace warning when the weekly limit is being spent faster than the week passes.
// Reads the session JSON from stdin. No dependencies.

const WEEK_SECONDS = 7 * 24 * 60 * 60;

export function formatStatus(data, nowSeconds = Date.now() / 1000) {
  const parts = [];
  parts.push(data?.model?.display_name ?? 'Claude');

  const context = data?.context_window?.used_percentage;
  if (typeof context === 'number') {
    const mark = context >= 70 ? ' ⚠ /compact o /clear' : '';
    parts.push(`ctx ${Math.round(context)}%${mark}`);
  }

  const fiveHour = data?.rate_limits?.five_hour?.used_percentage;
  if (typeof fiveHour === 'number') {
    parts.push(`5h ${Math.round(fiveHour)}%`);
  }

  const week = data?.rate_limits?.seven_day;
  if (typeof week?.used_percentage === 'number') {
    let text = `semana ${Math.round(week.used_percentage)}%`;
    if (typeof week.resets_at === 'number') {
      const elapsed = 1 - Math.max(0, week.resets_at - nowSeconds) / WEEK_SECONDS;
      const pace = Math.round(Math.min(1, Math.max(0, elapsed)) * 100);
      text += ` (ritmo ${pace}%)`;
      if (week.used_percentage > pace + 10) {
        text += ' ⚠ vas rápido';
      }
    }
    parts.push(text);
  }

  return parts.join(' | ');
}

async function main() {
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
  }
  let data = {};
  try {
    data = JSON.parse(input);
  } catch {
    // Show at least the fallback line when the input is not JSON.
  }
  process.stdout.write(formatStatus(data));
}

if (process.argv[1]?.endsWith('statusline.mjs')) {
  main();
}
