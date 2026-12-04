import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DEFAULT_TIME_ZONE,
    addDays,
    calendarDay,
    isValidTimeZone,
    normalizeTimeZone,
    today,
    weekRange,
} from '../src/dates.ts';

test('today resolves local calendar day across late-night UTC boundaries', () => {
    // 2026-11-16T23:30:00Z is:
    // - 2026-11-16 in UTC
    // - 2026-11-17 07:30 in Asia/Manila (+08:00)
    // - 2026-11-16 15:30 in America/Los_Angeles (-08:00)
    const lateUtc = new Date('2026-11-16T23:30:00Z');
    assert.equal(today(lateUtc), '2026-11-16');
    assert.equal(today(lateUtc, null), '2026-11-16');
    assert.equal(today(lateUtc, DEFAULT_TIME_ZONE), '2026-11-16');
    assert.equal(today(lateUtc, 'Asia/Manila'), '2026-11-17');
    assert.equal(today(lateUtc, 'America/Los_Angeles'), '2026-11-16');

    // 2026-11-16T02:30:00Z is still 2026-11-15 in America/Los_Angeles (-08:00)
    // and already 2026-11-16 in Asia/Manila (+08:00).
    const earlyUtc = new Date('2026-11-16T02:30:00Z');
    assert.equal(today(earlyUtc, 'UTC'), '2026-11-16');
    assert.equal(today(earlyUtc, 'Asia/Manila'), '2026-11-16');
    assert.equal(today(earlyUtc, 'America/Los_Angeles'), '2026-11-15');
});

test('today handles DST transitions accurately for IANA time zones', () => {
    // 2026-03-08 is US spring-forward day (PST -08:00 -> PDT -07:00).
    // At 2026-03-09T06:30:00Z:
    // - under PDT (-07:00) it is 2026-03-08 23:30
    // - at 07:30Z it is 2026-03-09 00:30
    assert.equal(
        today(new Date('2026-03-09T06:30:00Z'), 'America/Los_Angeles'),
        '2026-03-08',
    );
    assert.equal(
        today(new Date('2026-03-09T07:30:00Z'), 'America/Los_Angeles'),
        '2026-03-09',
    );
});

test('isValidTimeZone and normalizeTimeZone accept valid IANA zones and reject invalid strings', () => {
    assert.equal(isValidTimeZone('UTC'), true);
    assert.equal(isValidTimeZone('Asia/Manila'), true);
    assert.equal(isValidTimeZone('America/New_York'), true);
    assert.equal(isValidTimeZone('Mars/Olympus_Mons'), false);
    assert.equal(isValidTimeZone(''), false);

    assert.equal(normalizeTimeZone(null), null);
    assert.equal(normalizeTimeZone(undefined), null);
    assert.equal(normalizeTimeZone(''), null);
    assert.equal(normalizeTimeZone('  Asia/Tokyo  '), 'Asia/Tokyo');

    assert.throws(
        () => normalizeTimeZone('Not/A_Real_Zone'),
        /valid IANA time zone/i,
    );
});

test('weekRange computes dynamic display weeks from entryDate and weekStartsOn', () => {
    // 2026-11-18 is a Wednesday.
    assert.deepEqual(weekRange('2026-11-18', 1), {
        weekStart: '2026-11-16',
        weekEnd: '2026-11-22',
    });
    assert.deepEqual(weekRange('2026-11-18', 0), {
        weekStart: '2026-11-15',
        weekEnd: '2026-11-21',
    });
    assert.equal(calendarDay('2026-11-19') - calendarDay('2026-11-18'), 1);
    assert.equal(addDays('2026-11-18', -7), '2026-11-11');
});
