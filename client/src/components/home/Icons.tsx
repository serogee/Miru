export function IconDefinitions() {
    return (
        <svg
            className={styles.svgDefinitions}
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
        >
            <symbol id="arrow" viewBox="0 0 24 24">
                <path d="M4 11h13M12 5l6 7-6 7" />
            </symbol>
            <symbol id="spark" viewBox="0 0 24 24">
                <path d="M12 2v5h5v5h5M12 22v-5H7v-5H2M12 7H7v5m10 0v5h-5" />
            </symbol>
            <symbol id="leaf" viewBox="0 0 24 24">
                <path d="M19 4C9 3 3 7 5 14c2 7 14 5 14-10ZM5 21l10-11" />
            </symbol>
            <symbol id="heart" viewBox="0 0 24 24">
                <path d="M12 20 3 11V6h2V4h5l2 3 2-3h5v2h2v5Z" />
            </symbol>
            <symbol id="moon" viewBox="0 0 24 24">
                <path d="M19 15h-7v-3H9V5l3-3H7L2 7v9l6 6h8l6-6v-5Z" />
            </symbol>
            <symbol id="sun" viewBox="0 0 24 24">
                <path d="M8 7h8v2h2v7h-2v2H8v-2H6V9h2ZM12 1v3m0 17v2M1 12h3m17 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" />
            </symbol>
            <symbol id="cloud" viewBox="0 0 24 24">
                <path d="M5 16H2v-6h3V7h4V4h6v3h4v3h3v6H5Zm2 3v3m5-3v3m5-3v3" />
            </symbol>
            <symbol id="bolt" viewBox="0 0 24 24">
                <path d="m14 2-9 12h6l-1 8 9-13h-6Z" />
            </symbol>
            <symbol id="close" viewBox="0 0 24 24">
                <path d="m6 6 12 12M18 6 6 18" />
            </symbol>
        </svg>
    );
}

export type IconName =
    | 'arrow'
    | 'spark'
    | 'leaf'
    | 'heart'
    | 'moon'
    | 'sun'
    | 'cloud'
    | 'bolt';

export function Icon({
    name,
    className,
}: {
    name: IconName;
    className?: string;
}) {
    return (
        <svg className={className} aria-hidden="true">
            <use href={`#${name}`} />
        </svg>
    );
}

// Exact presentation values; scene coordinates remain in parallax.css.
const styles = {
    svgDefinitions: [
        'svg-definitions absolute w-[0px] h-[0px] overflow-hidden',
    ].join(' '),
} as const;
