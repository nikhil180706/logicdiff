import type { ComponentKind, LogicValue } from '@/types/circuit';

interface GateSvgProps {
  kind: ComponentKind;
  value?: LogicValue;
  className?: string;
}

/**
 * Crisp ANSI/IEEE standard vector symbols using CSS token colors
 * for razor-sharp rendering at 100%–150% DPI and zero WebGL overhead.
 */
export function GateSvg({ kind, value = '0', className = 'w-full h-full logic-svg' }: GateSvgProps) {
  const stroke = 'var(--ink-primary)';
  const panelBg = 'var(--bg-panel)';
  const isHigh = value === '1';
  const isError = value === 'E';

  const activeFill = isError
    ? 'var(--signal-error-bg)'
    : isHigh
      ? 'var(--signal-high-bg)'
      : panelBg;

  const activeStroke = isError
    ? 'var(--signal-error)'
    : isHigh
      ? 'var(--signal-high)'
      : stroke;

  switch (kind) {
    case 'switch':
      return (
        <svg viewBox="0 0 76 44" fill="none" className={className}>
          <rect
            x="3"
            y="4"
            width="62"
            height="36"
            rx="6"
            fill={activeFill}
            stroke={activeStroke}
            strokeWidth="1.6"
          />
          <line x1="65" y1="22" x2="76" y2="22" stroke={activeStroke} strokeWidth="1.6" />
          <rect
            x="10"
            y="13"
            width="30"
            height="18"
            rx="9"
            fill={isHigh ? 'var(--signal-high)' : 'var(--bg-panel-muted)'}
            stroke={activeStroke}
            strokeWidth="1.2"
          />
          <circle
            cx={isHigh ? 31 : 19}
            cy="22"
            r="6"
            fill="var(--bg-panel)"
            stroke={activeStroke}
            strokeWidth="1.1"
          />
          <text
            x="52"
            y="26.5"
            textAnchor="middle"
            fill={activeStroke}
            fontFamily="var(--font-mono)"
            fontSize="13"
            fontWeight="600"
          >
            {value}
          </text>
        </svg>
      );

    case 'clock':
      return (
        <svg viewBox="0 0 76 44" fill="none" className={className}>
          <rect
            x="3"
            y="4"
            width="62"
            height="36"
            rx="6"
            fill={activeFill}
            stroke={activeStroke}
            strokeWidth="1.6"
          />
          <line x1="65" y1="22" x2="76" y2="22" stroke={activeStroke} strokeWidth="1.6" />
          <path
            d="M12 28H20V16H30V28H40V16H50V28H56"
            stroke={activeStroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'led':
      return (
        <svg viewBox="0 0 72 44" fill="none" className={className}>
          <line x1="0" y1="22" x2="14" y2="22" stroke={activeStroke} strokeWidth="1.6" />
          <rect
            x="14"
            y="4"
            width="55"
            height="36"
            rx="6"
            fill={panelBg}
            stroke={activeStroke}
            strokeWidth="1.6"
          />
          <circle
            cx="33"
            cy="22"
            r="9.5"
            fill={
              isError
                ? 'var(--signal-error)'
                : isHigh
                  ? 'var(--signal-high)'
                  : 'var(--bg-panel-muted)'
            }
            stroke={activeStroke}
            strokeWidth="1.3"
          />
          <text
            x="55"
            y="26.5"
            textAnchor="middle"
            fill={isError ? 'var(--signal-error)' : isHigh ? 'var(--signal-high)' : 'var(--ink-secondary)'}
            fontFamily="var(--font-mono)"
            fontSize="13"
            fontWeight="600"
          >
            {value}
          </text>
        </svg>
      );

    case 'and':
      return (
        <svg viewBox="0 0 84 52" fill="none" className={className}>
          <line x1="0" y1="15.6" x2="16" y2="15.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="36.4" x2="16" y2="36.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="66" y1="26" x2="84" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M16 7H42C55.25 7 66 15.5 66 26C66 36.5 55.25 45 42 45H16V7Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'nand':
      return (
        <svg viewBox="0 0 88 52" fill="none" className={className}>
          <line x1="0" y1="15.6" x2="15" y2="15.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="36.4" x2="15" y2="36.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="72" y1="26" x2="88" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M15 7H39C52.25 7 63 15.5 63 26C63 36.5 52.25 45 39 45H15V7Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="67.5" cy="26" r="4.5" fill={panelBg} stroke={stroke} strokeWidth="1.8" />
        </svg>
      );

    case 'or':
      return (
        <svg viewBox="0 0 84 52" fill="none" className={className}>
          <line x1="0" y1="15.6" x2="21" y2="15.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="36.4" x2="21" y2="36.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="68" y1="26" x2="84" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M14 7C23 16 23 36 14 45H36C51 45 62 36.5 68 26C62 15.5 51 7 36 7H14Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'nor':
      return (
        <svg viewBox="0 0 88 52" fill="none" className={className}>
          <line x1="0" y1="15.6" x2="20" y2="15.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="36.4" x2="20" y2="36.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="73" y1="26" x2="88" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M13 7C22 16 22 36 13 45H33C48 45 58 36.5 64 26C58 15.5 48 7 33 7H13Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="68.5" cy="26" r="4.5" fill={panelBg} stroke={stroke} strokeWidth="1.8" />
        </svg>
      );

    case 'xor':
      return (
        <svg viewBox="0 0 86 52" fill="none" className={className}>
          <line x1="0" y1="15.6" x2="22" y2="15.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="36.4" x2="22" y2="36.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="70" y1="26" x2="86" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M11 7C20 16 20 36 11 45"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M18 7C27 16 27 36 18 45H38C53 45 64 36.5 70 26C64 15.5 53 7 38 7H18Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'xnor':
      return (
        <svg viewBox="0 0 90 52" fill="none" className={className}>
          <line x1="0" y1="15.6" x2="21" y2="15.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="36.4" x2="21" y2="36.4" stroke={stroke} strokeWidth="1.6" />
          <line x1="74" y1="26" x2="90" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M10 7C19 16 19 36 10 45"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M17 7C26 16 26 36 17 45H35C49 45 59 36.5 65 26C59 15.5 49 7 35 7H17Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="69.5" cy="26" r="4.5" fill={panelBg} stroke={stroke} strokeWidth="1.8" />
        </svg>
      );

    case 'vcc':
      return (
        <svg viewBox="0 0 68 40" fill="none" className={className}>
          <rect
            x="4"
            y="4"
            width="50"
            height="32"
            rx="6"
            fill="var(--signal-high-bg)"
            stroke="var(--signal-high)"
            strokeWidth="1.6"
          />
          <line x1="54" y1="20" x2="68" y2="20" stroke="var(--signal-high)" strokeWidth="1.6" />
          <text
            x="29"
            y="24.5"
            textAnchor="middle"
            fill="var(--signal-high)"
            fontFamily="var(--font-mono)"
            fontSize="12"
            fontWeight="700"
          >
            VCC
          </text>
        </svg>
      );

    case 'gnd':
      return (
        <svg viewBox="0 0 68 40" fill="none" className={className}>
          <rect
            x="4"
            y="4"
            width="50"
            height="32"
            rx="6"
            fill="var(--bg-panel-muted)"
            stroke={stroke}
            strokeWidth="1.6"
          />
          <line x1="54" y1="20" x2="68" y2="20" stroke={stroke} strokeWidth="1.6" />
          <text
            x="29"
            y="24.5"
            textAnchor="middle"
            fill={stroke}
            fontFamily="var(--font-mono)"
            fontSize="12"
            fontWeight="700"
          >
            GND
          </text>
        </svg>
      );

    case 'button':
      return (
        <svg viewBox="0 0 74 44" fill="none" className={className}>
          <rect
            x="3"
            y="4"
            width="60"
            height="36"
            rx="6"
            fill={activeFill}
            stroke={activeStroke}
            strokeWidth="1.6"
          />
          <line x1="63" y1="22" x2="74" y2="22" stroke={activeStroke} strokeWidth="1.6" />
          <circle
            cx="33"
            cy="22"
            r="9"
            fill={isHigh ? 'var(--signal-high)' : 'var(--bg-panel-muted)'}
            stroke={activeStroke}
            strokeWidth="1.4"
          />
        </svg>
      );

    case 'probe':
      return (
        <svg viewBox="0 0 68 40" fill="none" className={className}>
          <line x1="0" y1="20" x2="14" y2="20" stroke={activeStroke} strokeWidth="1.6" />
          <line x1="54" y1="20" x2="68" y2="20" stroke={activeStroke} strokeWidth="1.6" />
          <rect
            x="14"
            y="5"
            width="40"
            height="30"
            rx="15"
            fill={activeFill}
            stroke={activeStroke}
            strokeWidth="1.5"
          />
          <text
            x="34"
            y="24.5"
            textAnchor="middle"
            fill={activeStroke}
            fontFamily="var(--font-mono)"
            fontSize="12"
            fontWeight="700"
          >
            {value}
          </text>
        </svg>
      );

    case 'buffer':
      return (
        <svg viewBox="0 0 74 46" fill="none" className={className}>
          <line x1="0" y1="23" x2="16" y2="23" stroke={stroke} strokeWidth="1.6" />
          <line x1="58" y1="23" x2="74" y2="23" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M16 6L58 23L16 40V6Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'tristate':
      return (
        <svg viewBox="0 0 82 52" fill="none" className={className}>
          <line x1="0" y1="16.6" x2="18" y2="16.6" stroke={stroke} strokeWidth="1.6" />
          <line x1="0" y1="37.4" x2="36" y2="37.4" stroke={stroke} strokeWidth="1.4" />
          <line x1="36" y1="37.4" x2="36" y2="31" stroke={stroke} strokeWidth="1.4" />
          <line x1="62" y1="26" x2="82" y2="26" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M18 8L62 26L18 42V8Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'not':
      return (
        <svg viewBox="0 0 78 46" fill="none" className={className}>
          <line x1="0" y1="23" x2="16" y2="23" stroke={stroke} strokeWidth="1.6" />
          <line x1="63" y1="23" x2="78" y2="23" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M16 6L54 23L16 40V6Z"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="58.5" cy="23" r="4.5" fill={panelBg} stroke={stroke} strokeWidth="1.8" />
        </svg>
      );

    default:
      // Hardware IC block with subtle elevated header bar
      return (
        <svg viewBox="0 0 104 72" fill="none" className={className}>
          <rect
            x="4"
            y="4"
            width="96"
            height="64"
            rx="5"
            fill={panelBg}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M4 9C4 6.24 6.24 4 9 4H95C97.76 4 100 6.24 100 9V16H4V9Z"
            fill="var(--bg-panel-muted)"
          />
          <line x1="4" y1="16" x2="100" y2="16" stroke="var(--border-subtle)" strokeWidth="1" />
          <path d="M46 4A6 6 0 0 0 58 4" stroke={stroke} strokeWidth="1.2" fill="none" />
        </svg>
      );
  }
}

export function GatePreviewIcon({ kind }: { kind: ComponentKind }) {
  const shortLabels: Partial<Record<ComponentKind, string>> = {
    dip4: 'DIP4',
    const_byte: 'BYTE',
    rgb_led: 'RGB',
    buzzer: 'BUZ',
    dff: 'DFF',
    jkff: 'JK',
    tff: 'TFF',
    sr_latch: 'SRL',
    reg4: 'R4',
    reg8: 'R8',
    counter: 'CNT',
    mux: 'MUX',
    mux4: 'MX4',
    demux2: 'DMX',
    dec2to4: 'DEC',
    shifter: 'SHF',
    comparator: 'CMP',
    ram: 'RAM',
    rom: 'ROM',
    hex7seg: 'HEX',
    display8bit: '8B',
    half_adder: 'HA',
    full_adder: 'FA',
    alu4: 'ALU',
    alu8: 'ALU8',
    tunnel: 'NET',
    control_unit: 'CTRL',
    inst_decoder: 'IDEC',
  };
  const label = shortLabels[kind];

  return (
    <div className="relative flex h-7 w-11 items-center justify-center">
      <GateSvg kind={kind} value={kind === 'switch' || kind === 'led' ? '1' : '0'} />
      {label && (
        <span className="pointer-events-none absolute font-mono text-[8px] font-semibold tracking-tight text-[var(--ink-primary)]">
          {label}
        </span>
      )}
    </div>
  );
}
