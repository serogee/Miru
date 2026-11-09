// Shared utility strings contain complete Tailwind candidates.
export const buttonPresentation = [
    'button inline-flex items-center justify-center leading-[1.4] [transition-duration:0.2s,_0.2s,_0.2s]',
    '[transition-timing-function:ease,_ease,_ease] [transition-delay:0s,_0s,_0s]',
    '[transition-property:background,_transform,_box-shadow] border-[1px] border-solid',
    '[&:hover:not(:disabled)]:[transform:translateY(-2px)] [&:hover:not(:disabled)]:[box-shadow:rgba(0,_0,_0,_0.15)_0px_5px_0px]',
    'motion-reduce:[&:hover:not(:disabled)]:[transform:none] disabled:opacity-[0.5] disabled:[transform:none]',
    'disabled:[box-shadow:none]',
].join(' ');

export const containerPresentation = [
    'home-container w-[min(var(--container),_calc(100%_-_112px))] mx-[auto]',
    '[@media(width<=760px)]:w-[calc(100%_-_44px)]',
    '[@media(width>760px)_and_(width<=1100px)]:w-[calc(100%_-_72px)]',
].join(' ');
