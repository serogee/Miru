// @vitest-environment jsdom
import { createElement, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Select } from '../../../src/components/ui/Select';

const zones = [
    'UTC',
    'America/Chicago',
    'America/New_York',
    'Asia/Manila',
    'Asia/Tokyo',
    'Europe/Berlin',
    'Europe/London',
    'Pacific/Auckland',
];

function Harness({
    values,
    initial,
    label,
}: {
    values: string[];
    initial: string;
    label: string;
}) {
    const [value, setValue] = useState(initial);
    return createElement(Select, {
        'aria-label': label,
        value,
        onChange: (event) => setValue(event.target.value),
        children: values.map((item) =>
            createElement('option', { key: item, value: item }, item),
        ),
    });
}

function renderSelect(values = zones, initial = 'UTC') {
    render(createElement(Harness, { values, initial, label: 'Time zone' }));
    return document.querySelector('button')!;
}

function openFilter() {
    const trigger = renderSelect();
    fireEvent.click(trigger);
    const input = document.querySelector('input')!;
    return { trigger, input };
}

function optionNames() {
    return screen.queryAllByRole('option').map((option) => option.textContent);
}

describe('Select type-to-filter', () => {
    afterEach(() => {
        cleanup();
    });

    it('matches substrings and treats separators as spaces', () => {
        const { input } = openFilter();
        expect(input.getAttribute('role')).toBe('combobox');
        expect(input.getAttribute('placeholder')).toBe('UTC');
        expect(document.activeElement).toBe(input);

        fireEvent.change(input, { target: { value: 'manila' } });
        expect(optionNames()).toEqual(['Asia/Manila']);

        fireEvent.change(input, { target: { value: ' new york ' } });
        expect(optionNames()).toEqual(['America/New_York']);
    });

    it('shows No matches when nothing matches', () => {
        const { input } = openFilter();
        fireEvent.change(input, { target: { value: 'atlantis' } });
        expect(optionNames()).toEqual([]);
        expect(screen.getByText('No matches')).toBeTruthy();
    });

    it('picks the first match on Enter', () => {
        const { trigger, input } = openFilter();
        fireEvent.change(input, { target: { value: 'asia' } });
        expect(optionNames()).toEqual(['Asia/Manila', 'Asia/Tokyo']);
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(trigger.getAttribute('data-value')).toBe('Asia/Manila');
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(document.activeElement).toBe(trigger);
    });

    it('moves through matches with the arrow keys', () => {
        const { trigger, input } = openFilter();
        fireEvent.change(input, { target: { value: 'europe' } });
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(trigger.getAttribute('data-value')).toBe('Europe/London');
    });

    it('restores the previous value and focus on Escape', () => {
        const { trigger, input } = openFilter();
        fireEvent.change(input, { target: { value: 'tokyo' } });
        fireEvent.keyDown(input, { key: 'Escape' });
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(trigger.getAttribute('data-value')).toBe('UTC');
        expect(document.activeElement).toBe(trigger);

        fireEvent.click(trigger);
        expect(document.querySelector('input')!.value).toBe('');
        expect(optionNames()).toHaveLength(zones.length);
    });

    it('never renders an input for 7 or fewer options', () => {
        const trigger = renderSelect(zones.slice(0, 7));
        fireEvent.click(trigger);
        expect(screen.getByRole('listbox')).toBeTruthy();
        expect(document.querySelector('input')).toBeNull();
        fireEvent.keyDown(trigger, { key: 'a' });
        expect(document.querySelector('input')).toBeNull();
        expect(optionNames()).toHaveLength(7);
    });

    it('keeps the list open when the list itself is pressed', () => {
        const { input } = openFilter();
        const list = screen.getByRole('listbox');
        expect(fireEvent.pointerDown(list)).toBe(false);
        expect(fireEvent.mouseDown(list)).toBe(false);
        expect(document.activeElement).toBe(input);
        expect(screen.getByRole('listbox')).toBeTruthy();
    });
});
