/**
 * Keeps a backup of unsaved work in this browser (IndexedDB) and gives it back after a crash or a closed tab.
 * Separate from saving to a file: nothing here is needed for that to work.
 * Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
import RestorePointAPI from '../lib/tw-restore-point-api';
import log from '../lib/log';

const EVERY = 60 * 1000;
/** Set while the newest backup holds work that was never saved to a file. */
const FLAG = 'tinycodecamp:unsaved-backup';

const forgetLastSession = () => {
    try {
        localStorage.removeItem(FLAG);
    } catch (e) {
        log.warn('Could not clear the backup note', e);
    }
};

/**
 * Backs the project up every minute, if there are unsaved changes since the last backup.
 * @param {VirtualMachine} vm the VM
 * @param {Function} getState returns {ready, changed, title}
 */
const startBackups = (vm, getState) => {
    let dirty = false;
    let busy = false;
    vm.on('PROJECT_CHANGED', () => {
        dirty = true;
    });
    setInterval(async () => {
        const {ready, changed, title} = getState();
        if (!dirty || busy || !ready || !changed) return;
        busy = true;
        dirty = false;
        try {
            await RestorePointAPI.createRestorePoint(vm, title, RestorePointAPI.TYPE_AUTOMATIC);
            // It may have been saved to a file in the meantime.
            if (getState().changed) localStorage.setItem(FLAG, '1');
            await RestorePointAPI.removeExtraneousRestorePoints();
        } catch (e) {
            dirty = true;
            log.warn('Could not back up the project', e);
        }
        busy = false;
    }, EVERY);
};

/** The newest backup, if it holds unsaved work: {id, title, created}. Otherwise null. */
const findLastSession = async () => {
    try {
        if (!localStorage.getItem(FLAG)) return null;
        const {restorePoints} = await RestorePointAPI.getAllRestorePoints();
        return restorePoints.reduce((a, b) => (a && a.created >= b.created ? a : b), null);
    } catch (e) {
        log.warn('Could not look for a backup', e);
        return null;
    }
};

const loadLastSession = (vm, id) => RestorePointAPI.loadRestorePoint(vm, id);

export {startBackups, findLastSession, loadLastSession, forgetLastSession};
