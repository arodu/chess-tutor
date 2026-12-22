import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Docker build context excludes live git metadata and supports commit build args', () => {
    const dockerignore = fs.readFileSync(new URL('../.dockerignore', import.meta.url), 'utf8');
    const ignored = dockerignore.split(/\r?\n/).map((line) => line.trim());
    assert.ok(ignored.includes('.git'), '.dockerignore must exclude .git');

    const dockerfile = fs.readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
    assert.ok(!/^\s*COPY\s+\.git(?:\s|\/)/m.test(dockerfile), 'Dockerfile must not copy .git');
    assert.match(dockerfile, /ARG APP_COMMIT_SHA=/);
    assert.match(dockerfile, /ARG APP_COMMIT_DATE=/);

    const compose = fs.readFileSync(new URL('../docker-compose.yml', import.meta.url), 'utf8');
    assert.match(compose, /APP_COMMIT_SHA: \$\{APP_COMMIT_SHA:-\}/);
    assert.match(compose, /APP_COMMIT_DATE: \$\{APP_COMMIT_DATE:-\}/);
});
