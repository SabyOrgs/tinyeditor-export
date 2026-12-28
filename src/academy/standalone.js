/**
 * True when the editor is opened on its own instead of inside another page.
 * Only then does it show the File menu and offer every extension.
 * Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
const isPlay = new URLSearchParams(location.search).get('mode') === 'play';
const isStandalone = window.parent === window && !isPlay;

export {isPlay, isStandalone};
