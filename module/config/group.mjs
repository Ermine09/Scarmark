/** Solidify group: tokens chained together (GM tool). Pure data. */

/** Flags on the token document of a member (the system id is the scope): the id the members share, the id of the leader token (only it is moved by hand), and whether the group is merged into the leader (the others sit on it, not drawn, and follow it). */
export const GROUP_FLAGS = { id: "groupId", leader: "groupLeader", merged: "groupMerged" };

/** The picture drawn in the corner of every token of a group. */
export const GROUP_MARK = "systems/scarmark/icons/group-link.svg";

/** The picture drawn in the other corner of the leader token. */
export const GROUP_LEADER_MARK = "systems/scarmark/icons/group-leader.svg";
