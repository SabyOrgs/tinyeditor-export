/**
 * Fits the stage to the space the host page gives us. Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
import {STAGE_DISPLAY_SCALE_METADATA, STAGE_SIZE_MODES} from '../lib/layout-constants';
import {setStageSize} from '../reducers/stage-size';

import {isStandalone} from './standalone';

const BAR = isStandalone ? 52 : 0;
const PHONE = 768;
const isPhone = () => window.innerWidth < PHONE;

/** Phones get the widest stage that leaves room for the controls and tab bar. */
const fitStage = store => {
    const phone = isPhone();
    document.documentElement.classList.toggle('academy-phone', phone);
    const width = phone ?
        Math.max(200, Math.min(480, window.innerWidth - 10, (window.innerHeight - 120 - BAR) * 4 / 3)) :
        Math.max(240, Math.min(480, window.innerWidth * (window.innerWidth > 1250 ? 0.36 : 0.3)));
    STAGE_DISPLAY_SCALE_METADATA.large.width = Math.floor(width);
    STAGE_DISPLAY_SCALE_METADATA.small.width = phone ? Math.floor(width) : 240;
    STAGE_DISPLAY_SCALE_METADATA.full.scale = width / 480;
    STAGE_DISPLAY_SCALE_METADATA.constrained.scale = width / 480;
    if (store) {
        const current = store.getState().scratchGui.stageSize.stageSize;
        const other = current === STAGE_SIZE_MODES.small ? STAGE_SIZE_MODES.large : STAGE_SIZE_MODES.small;
        store.dispatch(setStageSize(other));
        store.dispatch(setStageSize(current));
    }
};

export {fitStage, isPhone};
