/**
 * Saves the project to a file and loads one back. Everything happens in the browser.
 * Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
import downloadBlob from '../lib/download-blob';
import {setProjectChanged, setProjectUnchanged} from '../reducers/project-changed';
import {setProjectTitle} from '../reducers/project-title';
import {getIsShowingProject, onLoadedProject, requestProjectUpload} from '../reducers/project-state';
import {openLoadingProject, closeLoadingProject} from '../reducers/modals';
import {toFilename, toTitle, explainLoadError} from './file-names';

const gui = store => store.getState().scratchGui;
const isReady = store => getIsShowingProject(gui(store).projectState.loadingState);

const nextPaint = () => new Promise(resolve => {
    requestAnimationFrame(() => setTimeout(resolve));
    // A hidden tab draws no frames.
    setTimeout(resolve, 100);
});

/** Downloads the project as a standard .sb3 file. */
const saveToComputer = async store => {
    const {vm, projectTitle} = gui(store);
    // The project is read right away, so edits made while the file is zipped count as new changes.
    const zipping = vm.saveProjectSb3();
    store.dispatch(setProjectUnchanged());
    try {
        downloadBlob(toFilename(projectTitle), await zipping);
    } catch (error) {
        store.dispatch(setProjectChanged());
        throw error;
    }
};

/**
 * Swaps the project for another one. If that fails half way, the current project is put back.
 * @param {object} store the Redux store
 * @param {Function} load loads the new project into the VM it is given
 * @returns {Promise<void>} resolves once the new project is showing
 */
const replaceProject = async (store, load) => {
    const {vm, projectChanged} = gui(store);
    store.dispatch(openLoadingProject());
    store.dispatch(requestProjectUpload(gui(store).projectState.loadingState));
    let success = false;
    try {
        await nextPaint();
        const backup = await vm.saveProjectSb3('arraybuffer');
        const [stage] = vm.runtime.targets;
        vm.stopAll();
        try {
            await load(vm);
            success = true;
        } catch (error) {
            // Files that aren't projects are turned away before the VM throws anything out.
            if (vm.runtime.targets[0] !== stage) await vm.loadProject(backup);
            throw error;
        }
    } finally {
        vm.renderer.draw();
        store.dispatch(onLoadedProject(gui(store).projectState.loadingState, false, success));
        store.dispatch(closeLoadingProject());
        // Loading fires change events of its own, some of them a moment later.
        await new Promise(resolve => setTimeout(resolve, 400));
        store.dispatch(!success && projectChanged ? setProjectChanged() : setProjectUnchanged());
    }
};

const loadFromComputer = async (store, file) => {
    const data = await file.arrayBuffer();
    await replaceProject(store, vm => vm.loadProject(data));
    store.dispatch(setProjectTitle(toTitle(file.name)));
};

export {isReady, saveToComputer, loadFromComputer, replaceProject, explainLoadError};
