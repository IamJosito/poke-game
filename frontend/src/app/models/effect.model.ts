/** A throw effect as `GET /api/shop/effects` lists it, with whether the account has bought it */
export type EffectOffer = {
  id: string;
  /** Name of the Poké Ball whose throw it is */
  ball: string;
  level: number;
  price: number;
  owned: boolean;
};

/** The effect a type of Poké Ball is thrown with; `GET /api/workshop/throws` lists the chosen ones */
export type ThrowChoice = { ballType: string; effectId: string };
