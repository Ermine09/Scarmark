/** Tokens that are only a picture on another token (a merged member of a group, a rider on its carrier) are not drawn, and cannot be clicked, for anybody, the GM too. */

/** Hide every token for which isHidden(tokenDocument) is true. Foundry recomputes the visibility of a token from `isVisible` on every perception refresh; the getters of several callers stack. */
export function hideTokensWhen(isHidden) {
  Hooks.once("ready", () => {
    const proto = CONFIG.Token.objectClass.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, "isVisible") ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(proto), "isVisible");
    if (!original?.get) return;
    Object.defineProperty(proto, "isVisible", {
      configurable: true,
      get() { return !isHidden(this.document) && original.get.call(this); }
    });
  });
}
