(function (root, factory) {
    const api = factory();

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }

    if (root) {
        root.CodeGlimpseTime = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const FALLBACK_TIMEZONES = [
        'UTC',
        'Asia/Shanghai',
        'Asia/Tokyo',
        'Asia/Singapore',
        'Asia/Kolkata',
        'Europe/London',
        'Europe/Paris',
        'Europe/Berlin',
        'America/New_York',
        'America/Chicago',
        'America/Denver',
        'America/Los_Angeles',
        'Australia/Sydney',
        'Pacific/Auckland'
    ];

    function getTimezones() {
        if (typeof Intl.supportedValuesOf === 'function') {
            return Array.from(new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]));
        }
        const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return Array.from(new Set([local, ...FALLBACK_TIMEZONES].filter(Boolean)));
    }

    const UNIT_SCALE = { seconds: 1000000n, milliseconds: 1000n, microseconds: 1n };

    function parseTimestamp(value, selectedUnit = 'auto') {
        const text = String(value).trim();
        if (!/^[+-]?\d+$/.test(text)) throw new SyntaxError('Timestamp must be an integer');
        const integer = BigInt(text);
        const digits = (integer < 0n ? -integer : integer).toString().length;
        const unit = selectedUnit === 'auto'
            ? (digits <= 11 ? 'seconds' : digits <= 14 ? 'milliseconds' : 'microseconds')
            : selectedUnit;
        if (!Object.hasOwn(UNIT_SCALE, unit)) throw new RangeError('Unsupported timestamp unit');
        const microseconds = integer * UNIT_SCALE[unit];
        // Unix instants before 1970 must round down, including partial milliseconds.
        const milliseconds = Number(microseconds / 1000n - (microseconds % 1000n < 0n ? 1n : 0n));
        const date = new Date(milliseconds);
        if (Number.isNaN(date.getTime())) throw new RangeError('Timestamp is outside the Date range');
        return { date, milliseconds, unit, microseconds: microseconds.toString() };
    }

    function timestampFromSeconds(seconds, selectedUnit = 'auto') {
        const unit = selectedUnit === 'auto' ? 'seconds' : selectedUnit;
        if (!Object.hasOwn(UNIT_SCALE, unit)) throw new RangeError('Unsupported timestamp unit');
        return (BigInt(seconds) * UNIT_SCALE.seconds / UNIT_SCALE[unit]).toString();
    }

    function createUtcDate(year, month, day, hour, minute, second) {
        const date = new Date(0);
        date.setUTCFullYear(year, month - 1, day);
        date.setUTCHours(hour, minute, second, 0);
        return date;
    }

    function parseDateTime(value) {
        const text = String(value).trim();
        const match = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
        if (!match) throw new SyntaxError('Date time must use YYYY-MM-DD HH:mm:ss');

        const parts = match.slice(1).map(Number);
        const [year, month, day, hour, minute, second] = parts;
        if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
            throw new RangeError('Date time contains an invalid component');
        }

        const date = createUtcDate(year, month, day, hour, minute, second);
        if (
            date.getUTCFullYear() !== year ||
            date.getUTCMonth() !== month - 1 ||
            date.getUTCDate() !== day ||
            date.getUTCHours() !== hour ||
            date.getUTCMinutes() !== minute ||
            date.getUTCSeconds() !== second
        ) {
            throw new RangeError('Date time contains an invalid calendar date');
        }
        return { year, month, day, hour, minute, second };
    }

    function getOffsetSeconds(date, timeZone) {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone,
            timeZoneName: 'longOffset'
        }).formatToParts(date);
        const value = parts.find(part => part.type === 'timeZoneName')?.value || 'GMT';
        const match = value.match(/^GMT([+-])(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
        if (!match) return 0;
        const seconds = Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] || 0);
        return match[1] === '+' ? seconds : -seconds;
    }

    function getOffsetMinutes(date, timeZone) {
        return getOffsetSeconds(date, timeZone) / 60;
    }

    function dateTimeCandidates(value, timeZone) {
        const parts = parseDateTime(value);
        const naiveUtc = createUtcDate(
            parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second
        ).getTime();
        const offsets = new Set();
        // Collect the offsets around the transition, including non-hour shifts.
        for (let hours = -48; hours <= 48; hours += 6) {
            offsets.add(getOffsetSeconds(new Date(naiveUtc + hours * 3600000), timeZone));
        }
        const candidates = Array.from(offsets, offset => (naiveUtc - offset * 1000) / 1000)
            .filter(seconds => formatDate(new Date(seconds * 1000), timeZone) === formatDateParts(parts))
            .sort((a, b) => a - b);
        if (!candidates.length) throw new RangeError('Date time does not exist in the selected timezone');
        return candidates;
    }

    function dateTimeToTimestamp(value, timeZone, choice) {
        const candidates = dateTimeCandidates(value, timeZone);
        if (choice === 'earlier') return candidates[0];
        if (choice === 'later') return candidates[candidates.length - 1];
        if (candidates.length > 1) throw new RangeError('Date time occurs more than once in the selected timezone');
        return candidates[0];
    }

    function formatDateParts(parts) {
        const year = String(parts.year).padStart(4, '0');
        const month = String(parts.month).padStart(2, '0');
        const day = String(parts.day).padStart(2, '0');
        const hour = String(parts.hour).padStart(2, '0');
        const minute = String(parts.minute).padStart(2, '0');
        const second = String(parts.second).padStart(2, '0');
        return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
    }

    function formatDate(date, timeZone) {
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
            throw new RangeError('Invalid date');
        }
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
        }).formatToParts(date).reduce((result, part) => {
            if (part.type !== 'literal') result[part.type] = Number(part.value);
            return result;
        }, {});
        return formatDateParts(parts);
    }

    return {
        dateTimeCandidates,
        dateTimeToTimestamp,
        formatDate,
        getOffsetMinutes,
        getTimezones,
        parseDateTime,
        parseTimestamp,
        timestampFromSeconds
    };
});
