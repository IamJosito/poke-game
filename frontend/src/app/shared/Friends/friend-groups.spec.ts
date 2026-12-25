import { BRENDAN, BROCK, DAWN, FAVOURITES, RIVALS } from '../../testing/friends';
import { groupSections, ListFilter } from './friend-groups';

describe('groupSections', () => {
  const all: ListFilter = { search: '', folded: new Set(), hideOffline: false };
  const friends = [
    { ...DAWN, id: 7, username: 'ada', groupId: 5 },
    { ...DAWN, groupId: 5 },
    { ...BROCK, groupId: 5 },
    BRENDAN,
  ];
  const seen = (filter: Partial<ListFilter>) =>
    groupSections(friends, [RIVALS, FAVOURITES], { ...all, ...filter }).map((section) => ({
      key: section.key,
      open: section.open,
      count: `${section.online}/${section.total}`,
      names: section.friends.map(({ username }) => username),
    }));

  it('puts who is online first, by name, and «General» after every group', () => {
    expect(seen({})).toEqual([
      { key: '5', open: true, count: '1/3', names: ['Brock', 'ada', 'Dawn'] },
      { key: '6', open: true, count: '0/0', names: [] },
      { key: 'general', open: true, count: '1/1', names: ['Brendan'] },
    ]);
  });

  it('hides who is offline without taking them out of the counters', () => {
    const [rivals] = seen({ hideOffline: true, folded: new Set(['5']) });
    expect(rivals).toEqual({ key: '5', open: false, count: '1/3', names: ['Brock'] });
  });

  it('only has the groups with a match while searching, all of them open', () => {
    expect(seen({ search: ' AD', folded: new Set(['5', 'general']) })).toEqual([
      { key: '5', open: true, count: '1/3', names: ['ada'] },
    ]);
    expect(seen({ search: 'ad', hideOffline: true })).toEqual([]);
  });

  it('has in «General» who is in a group that is gone', () => {
    const [general] = groupSections(friends, [], all);
    expect([general.key, general.total]).toEqual(['general', 4]);
  });
});
