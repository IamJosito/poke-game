import { Friend, FriendGroup } from '../../models/friend.model';

/** The key of «General», where the friends without a group are. The others go by their id */
export const GENERAL = 'general';

export const groupKey = (id: number | null | undefined): string =>
  id === null || id === undefined ? GENERAL : String(id);

/** A group as the list shows it */
export type GroupSection = {
  key: string;
  /** Null for «General», whose name is translated and which cannot be changed */
  group: FriendGroup | null;
  open: boolean;
  /** How many of all its friends are online, whether they are on screen or not */
  online: number;
  total: number;
  /** Those on screen while it is open */
  friends: Friend[];
};

export type ListFilter = {
  /** Part of a name; while there is one, every group with someone is open and the rest are away */
  search: string;
  folded: ReadonlySet<string>;
  hideOffline: boolean;
};

/** The groups in order and «General» at the end, each one with who is online first, by name. */
export function groupSections(
  friends: readonly Friend[],
  groups: readonly FriendGroup[],
  { search, folded, hideOffline }: ListFilter,
): GroupSection[] {
  const name = search.trim().toLowerCase();
  const known = new Set(groups.map(({ id }) => groupKey(id)));
  const keyOf = ({ groupId }: Friend) => {
    const key = groupKey(groupId);
    return known.has(key) ? key : GENERAL;
  };
  return [...groups, null]
    .map((group) => {
      const key = groupKey(group?.id);
      const all = friends
        .filter((friend) => keyOf(friend) === key)
        .sort(
          (one, other) =>
            Number(other.online) - Number(one.online) || one.username.localeCompare(other.username),
        );
      return {
        key,
        group,
        open: !!name || !folded.has(key),
        online: all.filter(({ online }) => online).length,
        total: all.length,
        friends: all.filter(
          ({ online, username }) =>
            (online || !hideOffline) && username.toLowerCase().includes(name),
        ),
      };
    })
    .filter(({ friends }) => !name || friends.length);
}
