import type { JSX } from 'preact';

interface IconProps {
  size?: number;
  class?: string;
}

function Svg({
  size = 16,
  class: className = '',
  children
}: IconProps & { children: JSX.Element | JSX.Element[] }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function IconDashboard({ size = 18, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <rect x="3" y="3" width="8" height="9" rx="2" />
      <rect x="13" y="3" width="8" height="5" rx="2" />
      <rect x="13" y="10" width="8" height="11" rx="2" />
      <rect x="3" y="14" width="8" height="7" rx="2" />
    </Svg>
  );
}

export function IconLog({ size = 18, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h10" />
    </Svg>
  );
}

export function IconPlus({ size = 18, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Svg>
  );
}

export function IconPlan({ size = 18, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

export function IconMore({ size = 18, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </Svg>
  );
}

export function IconArrowLeft({ size = 16, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </Svg>
  );
}

export function IconChevronLeft({ size = 16, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M15 18l-6-6 6-6" />
    </Svg>
  );
}

export function IconChevronRight({ size = 16, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M9 18l6-6-6-6" />
    </Svg>
  );
}

export function IconChevronDown({ size = 16, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

export function IconClose({ size = 16, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </Svg>
  );
}

export function IconCopy({ size = 14, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </Svg>
  );
}

export function IconDroplet({ size = 14, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </Svg>
  );
}

export function IconDumbbell({ size = 14, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <path d="M6.5 6.5l11 11" />
      <path d="M21 21l-1-1" />
      <path d="M3 3l1 1" />
      <path d="M18 22l4-4" />
      <path d="M2 6l4-4" />
      <path d="M3 10l7-7" />
      <path d="M14 21l7-7" />
    </Svg>
  );
}

export function IconTimer({ size = 14, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2" />
      <path d="M10 2h4" />
    </Svg>
  );
}

export function IconSearch({ size = 16, class: className }: IconProps) {
  return (
    <Svg size={size} class={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35" />
    </Svg>
  );
}
