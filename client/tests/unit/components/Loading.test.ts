// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
    Loading,
    type LoadingShape,
} from '../../../src/components/ui/primitives';

const shapes: LoadingShape[] = [
    'lines',
    'list',
    'cards',
    'form',
    'question',
    'clearing',
    'feature',
];

describe('Loading skeletons', () => {
    afterEach(cleanup);

    it('keeps the message for screen readers and hides the placeholder blocks', () => {
        render(createElement(Loading, { message: 'Loading check-ins…' }));
        const status = screen.getByRole('status');
        expect(status.getAttribute('aria-busy')).toBe('true');
        expect(status.getAttribute('data-loading')).toBe('lines');
        expect(status.textContent).toBe('Loading check-ins…');
        const blocks = status.querySelectorAll('[data-skeleton-block]');
        expect(blocks.length).toBeGreaterThan(0);
        blocks.forEach((block) =>
            expect(block.getAttribute('aria-hidden')).toBe('true'),
        );
    });

    it.each(shapes)('draws the %s shape', (shape) => {
        render(createElement(Loading, { message: 'Loading', shape }));
        const status = screen.getByRole('status');
        expect(status.getAttribute('data-loading')).toBe(shape);
        expect(
            status.querySelectorAll('[data-skeleton-block]').length,
        ).toBeGreaterThan(0);
    });

    it('draws as many rows as asked for', () => {
        render(
            createElement(Loading, {
                message: 'Loading',
                shape: 'list',
                count: 5,
            }),
        );
        expect(
            screen.getByRole('status').querySelectorAll('.size-12'),
        ).toHaveLength(5);
    });
});
