import { describe, it } from 'node:test';
import { formatStatus } from '../.claude/statusline.mjs';

const NOW = 1_800_000_000;
const DAY = 24 * 60 * 60;

describe('Claude Code status line', () => {
  it('shows only the model before the first response', (t) => {
    t.assert.snapshot([
      formatStatus({}, NOW),
      formatStatus({ model: { display_name: 'Sonnet' } }, NOW),
    ]);
  });

  it('shows context and plan usage on a calm week', (t) => {
    const data = {
      model: { display_name: 'Sonnet' },
      context_window: { used_percentage: 31.6 },
      rate_limits: {
        five_hour: { used_percentage: 12.2 },
        seven_day: { used_percentage: 40, resets_at: NOW + 3 * DAY },
      },
    };
    t.assert.snapshot(formatStatus(data, NOW));
  });

  it('warns about a full context and a week spent too fast', (t) => {
    const data = {
      model: { display_name: 'Sonnet' },
      context_window: { used_percentage: 75 },
      rate_limits: { seven_day: { used_percentage: 95, resets_at: NOW + 3 * DAY } },
    };
    t.assert.snapshot(formatStatus(data, NOW));
  });

  it('keeps the pace within the week when the reset time is odd', (t) => {
    const data = {
      rate_limits: {
        seven_day: { used_percentage: 10, resets_at: NOW + 9 * DAY },
      },
    };
    t.assert.snapshot([
      formatStatus(data, NOW),
      formatStatus({ rate_limits: { seven_day: { used_percentage: 10 } } }, NOW),
    ]);
  });
});
