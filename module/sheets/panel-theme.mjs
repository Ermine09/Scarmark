/** A window without a frame is not given the light or dark theme of the windows; a docked panel (time, combat) takes it so that it looks like them. */
export function followWindowTheme(element) {
  const theme = game.settings.get("core", "uiConfig")?.colorScheme?.applications;
  element.classList.remove("theme-light", "theme-dark");
  if (theme) element.classList.add(`theme-${theme}`);
}
