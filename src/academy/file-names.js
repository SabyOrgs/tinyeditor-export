/**
 * File names, titles and error text for the File menu. Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */

/** "Space Dodge" becomes "Space Dodge.sb3". Characters that Windows or macOS refuse are left out. */
const toFilename = title => {
    const clean = String(title || '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[. ]+|[. ]+$/g, '')
        .slice(0, 100)
        .trim();
    return `${clean || 'project'}.sb3`;
};

/** "Space Dodge.sb3" becomes "Space Dodge". */
const toTitle = filename => String(filename || '').replace(/\.[^.]*$/, '').slice(0, 100);

/** Turns the VM's errors into something a person can act on. */
const explainLoadError = error => {
    const text = String((error && error.message) || error);
    const extension = text.match(/(?:Unknown extension|Permission to load extension denied): (.+)/);
    if (extension) return `This project uses an extension that this editor doesn’t have: ${extension[1]}.`;
    return 'This file isn’t a Scratch project, or it is damaged. Choose a file that ends in .sb3, .sb2 or .sb.';
};

export {toFilename, toTitle, explainLoadError};
