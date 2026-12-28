import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toFilename, toTitle, explainLoadError} from '../src/academy/file-names.js';

test('files are named after the title', () => {
    assert.equal(toFilename('Space Dodge'), 'Space Dodge.sb3');
    assert.equal(toFilename('  What? A/B: "test"  '), 'What A B test.sb3');
    assert.equal(toFilename('Été 🚀'), 'Été 🚀.sb3');
    for (const empty of ['', '   ', '...', '///', null, undefined]) assert.equal(toFilename(empty), 'project.sb3');
});

test('the title is the file name without its extension', () => {
    assert.equal(toTitle('Space Dodge.sb3'), 'Space Dodge');
    assert.equal(toTitle('v1.2 final.SB2'), 'v1.2 final');
});

test('load errors are explained', () => {
    assert.match(explainLoadError(new Error('Unknown extension: abc')), /doesn’t have: abc\./);
    assert.match(explainLoadError('{"validationError":"x"}'), /isn’t a Scratch project/);
});
