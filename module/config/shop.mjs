/** Shops and money. Pure data. */

/** The tag that makes a gear item a coin: its `value` is what it is worth in pfennigs, its quantity how many the owner has. */
export const COIN_TAG = "coin";

/** The compendium the coins come from when a payer is given change they have no coin of. */
export const COIN_PACK = "scarmark.currencies";

/** The coins a shop gives change in and pays with, in pfennigs: a gulden, a groschen, a pfennig. */
export const COIN_CHANGE_VALUES = [100, 10, 1];

/** The item types a shop trades in (stackable loose items); anything else, a container with its contents, is not for sale. */
export const SHOP_ITEM_TYPES = ["gear", "potion", "weapon", "missile", "armor", "container"];
