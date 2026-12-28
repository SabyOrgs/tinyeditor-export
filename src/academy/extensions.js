/**
 * Which extensions may exist, and the lock-down for custom JavaScript blocks.
 * Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
import {isStandalone} from './standalone';

/** Lessons only get Pen and Music. On its own, the editor opens any project made on the Scratch website. */
const BUILT_IN = isStandalone ? [
    'pen', 'music', 'videoSensing', 'text2speech', 'translate', 'makeymakey',
    'microbit', 'ev3', 'boost', 'wedo2', 'gdxfor'
] : ['pen', 'music'];

/**
 * Face Sensing isn't part of the VM. Projects name it by this address, but it is never fetched from there:
 * the editor runs its own copy.
 */
const FACE_SENSING = 'https://extensions.turbowarp.org/lab/face-sensing.js';
const isFaceSensing = url => isStandalone && url === FACE_SENSING;

/** Extension code approved for this project. Exact text match, supplied by the host page. */
const approved = new Set();

const toExtensionURL = code => `data:application/javascript;charset=utf-8,${encodeURIComponent(code)}`;

const setApprovedCode = list => {
    approved.clear();
    for (const code of list) approved.add(toExtensionURL(code));
};

const no = () => Promise.resolve(false);

/** Everything is refused except running approved code inside a sandboxed iframe. */
const lockedSecurityManager = {
    getSandboxMode: url => Promise.resolve(isFaceSensing(url) ? 'unsandboxed' : 'iframe'),
    canLoadExtensionFromProject: url => Promise.resolve(approved.has(url) || isFaceSensing(url)),
    rewriteExtensionURL: url => Promise.resolve(
        isFaceSensing(url) ? new URL('extensions/face-sensing.js', document.baseURI).href : url
    ),
    canFetch: no,
    canOpenWindow: no,
    canRedirect: no,
    canRecordAudio: no,
    canRecordVideo: no,
    canReadClipboard: no,
    canNotify: no,
    canGeolocate: no,
    canEmbed: no,
    canDownload: no
};

const limitExtensions = vm => {
    const manager = vm.extensionManager;
    for (const id of Object.keys(manager.builtinExtensions)) {
        if (!BUILT_IN.includes(id)) delete manager.builtinExtensions[id];
    }
    // The GUI doesn't pass this one on to the VM.
    manager.securityManager.rewriteExtensionURL = lockedSecurityManager.rewriteExtensionURL;
    const load = manager.loadExtensionURL.bind(manager);
    manager.loadExtensionURL = url => {
        if (BUILT_IN.includes(url) || approved.has(url) || isFaceSensing(url)) return load(url);
        return Promise.reject(new Error('This block is not available here.'));
    };
};

export {BUILT_IN, approved, setApprovedCode, toExtensionURL, lockedSecurityManager, limitExtensions};
