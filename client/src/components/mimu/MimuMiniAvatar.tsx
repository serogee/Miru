export function MimuMiniAvatar({
    className = 'size-5',
}: {
    className?: string;
}) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 36 18"
            shapeRendering="crispEdges"
            stroke="none"
            aria-hidden="true"
            className={`shrink-0 ${className}`}
        >
            <path
                fill="#80cdd8"
                d="M4 16v-5h2V8h3V5h4V3h3V2h4v1h3v2h4v3h3v3h2v5Z"
            />
            <path fill="#58aec5" d="M28 10h2v1h2v5H4v-1h24Z" />
            <path fill="#c5f3e8" d="M10 7h4v2h-4v3H8V9h2Z" />
            <path fill="#0a3437" d="M12 10h2v3h-2zm10 0h2v3h-2Z" />
        </svg>
    );
}
