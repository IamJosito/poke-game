/**
 * The animations as the design (CombateAtaque) draws them. Where they exist they win over the ones
 * of Showdown they were ported from.
 */
import { AnimData, AnimTable, ScenePos } from './scene-types';

const contactattack: AnimData = {
  anim(scene, [attacker, defender]) {
    attacker.anim(
      { x: defender.x, y: defender.y + 80, z: defender.behind(-30), time: 400 },
      'ballistic',
    );
    attacker.anim({ x: defender.x, y: defender.y + 5, z: defender.z, time: 100 });
    attacker.anim({ time: 500 }, 'ballistic2Back');
    defender.delay(450);
    defender.anim({ z: defender.behind(20), time: 100 }, 'swing');
    defender.anim({ time: 300 }, 'swing');
    scene.wait(500);
  },
};

const scratch: AnimData = {
  anim(scene, args) {
    const [, defender] = args;
    contactattack.anim(scene, args);
    scene.showEffect(
      'rightslash',
      { x: defender.x, y: defender.y, z: defender.z, scale: 1, opacity: 1, time: 500 },
      { scale: 3, opacity: 0, time: 800 },
      'linear',
      'fade',
    );
  },
};

const flamethrower: AnimData = {
  anim(scene, [attacker, defender]) {
    const balls = [
      { x: 0, y: 0, z: defender.z },
      { x: 10, y: -5, z: defender.behind(0) },
      { x: -10, y: 5, z: defender.behind(0) },
      { x: 0, y: -5, z: defender.behind(0) },
    ];
    balls.forEach(({ x, y, z }, index) =>
      scene.showEffect(
        'fireball',
        { x: attacker.x, y: attacker.y, z: attacker.z, scale: 1, opacity: 0.7, time: index * 100 },
        { x: defender.x + x, y: defender.y + y, z, opacity: 0.6, time: 400 + index * 100 },
        'decel',
        'explode',
      ),
    );
  },
};

const growl: AnimData = {
  anim(scene, [attacker]) {
    const waves = [
      { start: 0, end: 400 },
      { start: 150, end: 600 },
      { start: 300, end: 800 },
    ];
    for (const { start, end } of waves) {
      scene.showEffect(
        'wisp',
        { x: attacker.x, y: attacker.y, z: attacker.z, scale: 0, opacity: 0.7, time: start },
        { z: attacker.behind(-50), scale: 5, opacity: 0, time: end },
        'linear',
      );
    }
  },
};

const smokescreen: AnimData = {
  anim(scene, [attacker, defender]) {
    const clouds = [
      { x: 0, y: 0 },
      { x: 40, y: -20 },
      { x: -30, y: -10 },
    ];
    clouds.forEach(({ x, y }, index) =>
      scene.showEffect(
        'blackwisp',
        { x: attacker.x, y: attacker.y, z: attacker.z, scale: 0.1, opacity: 0, time: index * 100 },
        {
          x: defender.x + x,
          y: defender.y + y,
          z: defender.z,
          scale: 0.7,
          opacity: 1,
          time: 400 + index * 100,
        },
        'ballistic',
        'explode',
      ),
    );
  },
};

/** The design's versions, under the id Showdown gives each move */
export const DESIGN_MOVE_ANIMS: AnimTable = {
  contactattack,
  tackle: contactattack,
  slam: contactattack,
  scratch,
  flamethrower,
  ember: flamethrower,
  growl,
  smokescreen,
};

const brn: AnimData = {
  anim(scene, [victim]) {
    scene.showEffect(
      'fireball',
      { x: victim.x - 20, y: victim.y - 15, z: victim.z, scale: 0.2, opacity: 0.3 },
      { x: victim.x + 40, y: victim.y + 15, z: victim.z, scale: 1, opacity: 1, time: 300 },
      'swing',
      'fade',
    );
  },
};

const psn: AnimData = {
  anim(scene, [victim]) {
    [30, -30, 0].forEach((x, index) =>
      scene.showEffect(
        'purplewisp',
        {
          x: victim.x + x,
          y: victim.y - 40,
          z: victim.z,
          scale: 0.2,
          opacity: 1,
          time: index * 100,
        },
        { y: victim.y, scale: 1, opacity: 0.5, time: 300 + index * 100 },
        'decel',
        'fade',
      ),
    );
  },
};

const slp: AnimData = {
  anim(scene, [victim]) {
    for (const start of [0, 200]) {
      scene.showEffect(
        'wisp',
        { x: victim.x, y: victim.y + 20, z: victim.z, scale: 0.5, opacity: 0.1, time: start },
        {
          x: victim.x,
          y: victim.y + 20,
          z: victim.behind(-50),
          scale: 1.5,
          opacity: 1,
          time: 400 + start,
        },
        'ballistic2Under',
        'fade',
      );
    }
  },
};

const par: AnimData = {
  anim(scene, [victim]) {
    scene.showEffect(
      'electroball',
      { x: victim.x, y: victim.y, z: victim.z, scale: 1.5, opacity: 0.2 },
      { scale: 2, opacity: 0.1, time: 300 },
      'linear',
      'fade',
    );
    victim.delay(100);
    for (const x of [-1, 1, -1, 1, -1]) {
      victim.anim({ x: victim.x + x, time: 75 }, 'swing');
    }
    victim.anim({ time: 100 }, 'accel');
  },
};

const frz: AnimData = {
  anim(scene, [victim]) {
    const shards = [
      { x: -30, y: 0, start: 200, end: 600 },
      { x: 0, y: -30, start: 300, end: 650 },
      { x: 15, y: 0, start: 400, end: 700 },
    ];
    for (const { x, y, start, end } of shards) {
      scene.showEffect(
        'icicle',
        { x: victim.x + x, y: victim.y + y, z: victim.z, scale: 0.5, opacity: 0.5, time: start },
        { scale: 0.9, opacity: 0, time: end },
        'linear',
        'fade',
      );
    }
    scene.showEffect(
      'wisp',
      { x: victim.x, y: victim.y, z: victim.z, scale: 1, opacity: 0.5 },
      { scale: 3, opacity: 0, time: 600 },
      'linear',
      'fade',
    );
  },
};

const confused: AnimData = {
  anim(scene, [victim]) {
    const sparks: { side: number; scale: number; start: ScenePos['time']; end: number }[] = [
      { side: 50, scale: 0.15, start: 400, end: 600 },
      { side: -50, scale: 0.15, start: 400, end: 600 },
      { side: 50, scale: 0.4, start: 600, end: 800 },
      { side: -50, scale: 0.4, start: 600, end: 800 },
    ];
    sparks.forEach(({ side, scale, start, end }, index) =>
      scene.showEffect(
        'electroball',
        {
          x: victim.x + side,
          y: victim.y + 30,
          z: victim.z,
          scale: index === 3 ? 0.15 : 0.1,
          opacity: 1,
          time: start,
        },
        { x: victim.x - side, scale, opacity: 0.4, time: end },
        'linear',
        'fade',
      ),
    );
  },
};

const confusedselfhit: AnimData = {
  anim(scene, [victim]) {
    scene.showEffect(
      'wisp',
      { x: victim.x, y: victim.y, z: victim.z, scale: 0, opacity: 0.5 },
      { scale: 2, opacity: 0, time: 200 },
      'linear',
    );
    victim.delay(50);
    victim.anim(
      { x: victim.x + (victim.isFrontSprite ? -2 : 2), z: victim.behind(5), time: 100 },
      'swing',
    );
    victim.anim({ time: 300 }, 'swing');
  },
};

/** Under the names of Showdown's `BattleStatusAnims` */
export const DESIGN_STATUS_ANIMS = {
  brn,
  psn,
  slp,
  par,
  frz,
  confused,
  confusedselfhit,
} satisfies AnimTable;
