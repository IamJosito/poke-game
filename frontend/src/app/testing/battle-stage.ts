import { Stage } from '../shared/BattleAnimations/scene';

function box(left: number, top: number): DOMRect {
  return { left, top, width: 80, height: 80 } as DOMRect;
}

function place(element: HTMLElement, rect: DOMRect): void {
  element.getBoundingClientRect = () => rect;
  Object.defineProperty(element, 'offsetWidth', { value: rect.width });
  Object.defineProperty(element, 'offsetHeight', { value: rect.height });
}

/**
 * A battle laid out, as jsdom lays nothing out: the player's Pokémon at (100, 300) and the rival
 * at (346, 300), the distance the animations are drawn for
 */
export function battleStage({ attackerIsRival = false } = {}): Stage {
  const root = document.body.appendChild(document.createElement('div'));
  place(root, { left: 0, top: 0, width: 600, height: 400 } as DOMRect);
  const player = root.appendChild(document.createElement('img'));
  const rival = root.appendChild(document.createElement('img'));
  player.src = 'back.png';
  rival.src = 'front.png';
  place(player, box(60, 260));
  place(rival, box(306, 260));
  const backdrop = root.appendChild(document.createElement('div'));
  return attackerIsRival
    ? { root, attacker: rival, defender: player, attackerIsRival, backdrop }
    : { root, attacker: player, defender: rival, attackerIsRival, backdrop };
}
