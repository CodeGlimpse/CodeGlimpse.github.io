const test = require('node:test');
const assert = require('node:assert/strict');

const password = require('../assets/js/tools/password-core.js');

function deterministicSource() {
    let value = 0;
    return (count) => Uint8Array.from({ length: count }, () => {
        value = (value + 37) % 256;
        return value;
    });
}

test('generates passwords containing every selected character class', () => {
    const generated = password.generate({ length: 24 }, deterministicSource());
    assert.equal(generated.length, 24);
    assert.match(generated, /[a-z]/);
    assert.match(generated, /[A-Z]/);
    assert.match(generated, /[0-9]/);
    assert.match(generated, /[!@#$%^&*()\-_=+\[\]{};:,.?]/);
});

test('excludes ambiguous characters and creates bounded batches', () => {
    const generated = password.generateMany({
        excludeAmbiguous: true,
        length: 16,
        symbols: false
    }, 5, deterministicSource());
    assert.equal(generated.length, 5);
    assert.ok(generated.every((value) => !/[Il1O0o]/.test(value)));
});

test('estimates entropy and validates generation options', () => {
    assert.ok(password.estimateEntropy({ length: 20, symbols: false }) > 100);
    assert.throws(() => password.generate({ length: 7 }, deterministicSource()), /between 8 and 128/);
    assert.throws(() => password.generate({
        length: 20,
        lower: false,
        upper: false,
        numbers: false,
        symbols: false
    }, deterministicSource()), /at least one character set/);
});

test('enforces length, count, and deterministic source contracts', () => {
    assert.equal(password.normalizeOptions({ length: 8 }).length, 8);
    assert.equal(password.generateMany({ length: 8 }, 20, deterministicSource()).length, 20);
    assert.throws(() => password.generate({ length: 129 }, deterministicSource()), /between 8 and 128/);
    assert.throws(() => password.generateMany({ length: 8 }, 21, deterministicSource()), /between 1 and 20/);
    assert.throws(() => password.generate({ length: 8 }, () => new Uint8Array(1)), /requested byte count/);
});

function validPasswordCount(options) {
    // Independent dynamic program: each transition adds one character from a
    // selected class, tracking the classes seen so far.
    const normalized = password.normalizeOptions(options);
    const size = 1 << normalized.sets.length;
    let counts = Array(size).fill(0n);
    counts[0] = 1n;
    for (let i = 0; i < normalized.length; i += 1) {
        const next = Array(size).fill(0n);
        for (let mask = 0; mask < size; mask += 1) {
            normalized.sets.forEach((set, index) => {
                next[mask | (1 << index)] += counts[mask] * BigInt(set.characters.length);
            });
        }
        counts = next;
    }
    return counts[size - 1];
}

test('entropy counts only passwords satisfying every selected class', () => {
    for (let mask = 1; mask < 16; mask += 1) {
        for (const excludeAmbiguous of [false, true]) {
            for (const length of [8, 128]) {
                const options = {
                    length, excludeAmbiguous,
                    lower: Boolean(mask & 1), upper: Boolean(mask & 2),
                    numbers: Boolean(mask & 4), symbols: Boolean(mask & 8)
                };
                const expected = Math.log2(Number(validPasswordCount(options)));
                assert.ok(Math.abs(password.estimateEntropy(options) - expected) < 1e-10,
                    `entropy mismatch mask ${mask}, length ${length}, exclude ${excludeAmbiguous}`);
            }
        }
    }
});

test('generation rejects a whole candidate missing a class, then keeps direct uniform draws', () => {
    const options = { length: 8, lower: true, upper: false, numbers: true, symbols: false };
    // First candidate has only lower-case letters. Second candidate includes
    // both classes. Byte 255 is outside the unbiased range for a 36-char pool.
    const supplied = [0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 26, 1, 27, 2, 28, 3, 29];
    const source = (count) => Uint8Array.from({ length: count }, (_, index) => supplied[index] ?? 0);
    assert.equal(password.generate(options, source), 'a0b1c2d3');
});

test('unusable randomness fails closed instead of forcing required classes', () => {
    assert.throws(() => password.generate({ length: 8 }, (count) => new Uint8Array(count)),
        /could not generate a password satisfying every selected class/i);
});
