/** Carrying: one character riding on another (in a bag, on a shoulder, on a mount). Pure data. */

/** The default body weight in kg by the size of a token, its side in grid squares (the square root of its area, scale included): [side, kg]. A cat is about 0.3, a child 0.5, a human 1, a horse 2. Between the rows the weight follows a straight line on a log-log scale (rules/carrying.mjs bodyWeightKg), roughly weight = 75 x side^2.6, above the last row the weight grows with the cube of the side. The sheet can override it (system.weightOverride). */
export const BODY_WEIGHT_BY_SIZE = [[0.3, 4], [0.5, 15], [1, 75], [1.5, 200], [2, 600]];

/** The modes of carrying: how the carried one takes part (rules/carrying.mjs). */
export const CARRY_MODES = ["bag", "mount"];

/** Flags on the token document of the one that is carried (the system id is the scope). */
export const CARRY_FLAGS = { carrier: "carriedBy", mode: "carryMode" };
