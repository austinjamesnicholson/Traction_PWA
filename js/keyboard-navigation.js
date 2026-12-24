export function keyboardObscuresNavigation({ focused, restingHeight, layoutHeight, visibleHeight, scale = 1 }) {
  return focused && scale === 1 && Math.max(restingHeight, layoutHeight) - visibleHeight > 120;
}
export function installKeyboardNavigation(win = window, doc = document) {
  const viewport = win.visualViewport;
  if (!viewport) return;
  let restingHeight = Math.max(win.innerHeight, viewport.height);
  let keyboardOpen = false;
  const update = () => {
    const input = doc.activeElement;
    const focused = Boolean(input?.matches?.('textarea, input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]), [contenteditable="true"]'));
    const layoutHeight = Math.max(win.innerHeight, doc.documentElement.clientHeight);
    // Browsers may shrink either viewport. Keep the pre-keyboard height until
    // dismissal, and do not mistake pinch zoom for an on-screen keyboard.
    const obscured = keyboardObscuresNavigation({ focused: focused || keyboardOpen, restingHeight, layoutHeight, visibleHeight: viewport.height, scale: viewport.scale });
    keyboardOpen = obscured;
    doc.documentElement.classList.toggle("keyboard-open", obscured);
    if (obscured)
      doc.documentElement.style?.setProperty("--keyboard-viewport-height", `${viewport.height}px`);
    else
      doc.documentElement.style?.removeProperty("--keyboard-viewport-height");
    if (!obscured && (!focused || viewport.height >= restingHeight - 120))
      restingHeight = Math.max(layoutHeight, viewport.height);
  };
  const queue = () => win.requestAnimationFrame(update);
  viewport.addEventListener("resize", queue);
  win.addEventListener("resize", queue);
  doc.addEventListener("focusin", queue);
  doc.addEventListener("focusout", queue);
  win.addEventListener("orientationchange", () => {
    restingHeight = viewport.height;
    queue();
  });
  update();
}
