<template>
    <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        class="brand-icon"
        aria-hidden="true"
        focusable="false"
    >
        <g transform="translate(31.5 41.5) scale(0.8)" fill="currentColor">
            <path
                d="M -8 -9 L 8 -9 C 10 -9 11.2 -6.2 12 -3.2 C 12.6 -1 11.4 0 9 0 L -9 0 C -11.4 0 -12.6 -1 -12 -3.2 C -11.2 -6.2 -10 -9 -8 -9 Z"
            />
            <path
                d="M -5.5 -27 L 5.5 -27 C 5.2 -20.5 7 -13.5 8.5 -9 L -8.5 -9 C -7 -13.5 -5.2 -20.5 -5.5 -27 Z"
            />
            <rect x="-7.5" y="-31" width="15" height="4.2" rx="2.1" />
            <circle cx="0" cy="-36" r="5.6" />
        </g>
        <path
            class="brand-icon-cut"
            d="M141.3 405.5L98.7 448L64 448C46.3 448 32 462.3 32 480L32 544C32 561.7 46.3 576 64 576L384.5 576C413.5 576 441.8 566.7 465.2 549.5L591.8 456.2C609.6 443.1 613.4 418.1 600.3 400.3C587.2 382.5 562.2 378.7 544.4 391.8L424.6 480L312 480C298.7 480 288 469.3 288 456C288 442.7 298.7 432 312 432L384 432C401.7 432 416 417.7 416 400C416 382.3 401.7 368 384 368L231.8 368C197.9 368 165.3 381.5 141.3 405.5z"
            transform="translate(1.79 -0.59) scale(0.094)"
            fill="currentColor"
            stroke-width="22"
            paint-order="stroke"
            stroke-linejoin="round"
        />
        <path
            d="M141.3 405.5L98.7 448L64 448C46.3 448 32 462.3 32 480L32 544C32 561.7 46.3 576 64 576L384.5 576C413.5 576 441.8 566.7 465.2 549.5L591.8 456.2C609.6 443.1 613.4 418.1 600.3 400.3C587.2 382.5 562.2 378.7 544.4 391.8L424.6 480L312 480C298.7 480 288 469.3 288 456C288 442.7 298.7 432 312 432L384 432C401.7 432 416 417.7 416 400C416 382.3 401.7 368 384 368L231.8 368C197.9 368 165.3 381.5 141.3 405.5z"
            transform="translate(1.79 -0.59) scale(0.094)"
            fill="currentColor"
        />
    </svg>
</template>

<style scoped>
.brand-icon {
    display: block;
    width: 100%;
    height: 100%;
}

.brand-icon-cut {
    stroke: var(--brand-icon-bg, var(--accent-soft, transparent));
}
</style>
