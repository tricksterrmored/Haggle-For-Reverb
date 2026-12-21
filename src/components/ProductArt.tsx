import type { ArtKind, ArtTone } from "@/lib/types";

interface ProductArtProps {
  art: ArtKind;
  tone: ArtTone;
  className?: string;
}

function ArtShape({ art }: { art: ArtKind }) {
  const ink = "var(--art-ink)";
  const accent = "var(--art-accent)";
  const pale = "var(--art-pale)";

  switch (art) {
    case "bike":
      return (
        <>
          <ellipse cx="200" cy="254" rx="122" ry="10" fill={ink} opacity="0.13" />
          <g fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="112" cy="194" r="56" strokeWidth="7" />
            <circle cx="112" cy="194" r="42" strokeWidth="2" opacity="0.22" />
            <circle cx="288" cy="194" r="56" strokeWidth="7" />
            <circle cx="288" cy="194" r="42" strokeWidth="2" opacity="0.22" />
            <path d="M112 194 L176 116 L214 194 Z" />
            <path d="M176 116 L272 116 L214 194" />
            <path d="M272 116 L288 194" />
            <path d="M272 116 L264 92 L242 90" />
            <path d="M176 116 L166 94 L148 94" />
            <path d="M214 194 L230 216 L246 216" />
          </g>
          <path d="M148 94 H194" stroke={accent} strokeWidth="11" strokeLinecap="round" />
          <path d="M242 90 L268 92" stroke={accent} strokeWidth="11" strokeLinecap="round" />
          <circle cx="112" cy="194" r="7" fill={accent} />
          <circle cx="288" cy="194" r="7" fill={accent} />
          <circle cx="214" cy="194" r="8" fill={pale} stroke={ink} strokeWidth="4" />
        </>
      );

    case "camera":
      return (
        <>
          <ellipse cx="200" cy="252" rx="126" ry="10" fill={ink} opacity="0.13" />
          <path d="M150 112 L164 86 H220 L234 112 Z" fill={ink} />
          <rect x="82" y="110" width="236" height="128" rx="27" fill={ink} />
          <rect x="98" y="126" width="38" height="16" rx="8" fill={pale} opacity="0.28" />
          <rect x="262" y="152" width="36" height="8" rx="4" fill={pale} opacity="0.28" />
          <circle cx="204" cy="174" r="55" fill={pale} />
          <circle cx="204" cy="174" r="41" fill={ink} />
          <circle cx="204" cy="174" r="27" fill={accent} />
          <circle cx="191" cy="161" r="8" fill={pale} opacity="0.62" />
          <circle cx="288" cy="136" r="8" fill={accent} />
        </>
      );

    case "headphones":
      return (
        <>
          <ellipse cx="200" cy="262" rx="104" ry="9" fill={ink} opacity="0.12" />
          <path
            d="M104 178 C104 66 296 66 296 178"
            fill="none"
            stroke={ink}
            strokeWidth="19"
            strokeLinecap="round"
          />
          <path
            d="M122 160 C128 88 272 88 278 160"
            fill="none"
            stroke={pale}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.45"
          />
          <rect x="80" y="156" width="74" height="104" rx="31" fill={ink} />
          <rect x="246" y="156" width="74" height="104" rx="31" fill={ink} />
          <rect x="102" y="178" width="26" height="62" rx="13" fill={accent} />
          <rect x="272" y="178" width="26" height="62" rx="13" fill={accent} />
          <rect x="90" y="170" width="6" height="72" rx="3" fill={pale} opacity="0.2" />
          <rect x="304" y="170" width="6" height="72" rx="3" fill={pale} opacity="0.2" />
        </>
      );

    case "espresso":
      return (
        <>
          <ellipse cx="200" cy="254" rx="110" ry="11" fill={ink} opacity="0.14" />
          <path
            d="M270 148 C300 158 302 190 292 220"
            fill="none"
            stroke={ink}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx="270" cy="148" r="9" fill={accent} />
          <rect x="116" y="76" width="156" height="152" rx="23" fill={ink} />
          <rect x="132" y="92" width="122" height="28" rx="10" fill={pale} opacity="0.18" />
          <circle cx="144" cy="106" r="5" fill={accent} />
          <circle cx="160" cy="106" r="5" fill={pale} opacity="0.45" />
          <circle cx="176" cy="106" r="5" fill={pale} opacity="0.45" />
          <rect x="136" y="140" width="50" height="22" rx="8" fill={pale} opacity="0.9" />
          <path d="M138 151 L92 151" stroke={accent} strokeWidth="11" strokeLinecap="round" />
          <rect x="146" y="188" width="38" height="28" rx="7" fill={pale} />
          <circle cx="189" cy="202" r="9" fill="none" stroke={pale} strokeWidth="5" />
          <rect x="98" y="226" width="192" height="18" rx="9" fill={ink} />
          <rect x="112" y="231" width="164" height="4" rx="2" fill={pale} opacity="0.25" />
        </>
      );

    case "console":
      return (
        <>
          <ellipse cx="202" cy="250" rx="96" ry="11" fill={ink} opacity="0.14" />
          <path
            d="M170 56 C194 44 220 56 226 88 L240 232 H194 L180 96 C176 78 172 66 170 56 Z"
            fill={ink}
          />
          <path
            d="M242 56 C266 64 280 88 280 120 L276 232 H238 L232 96 C232 78 236 64 242 56 Z"
            fill={pale}
          />
          <path
            d="M242 56 C266 64 280 88 280 120 L276 232 H238 L232 96 C232 78 236 64 242 56 Z"
            fill="none"
            stroke={ink}
            strokeWidth="4"
            opacity="0.28"
          />
          <path
            d="M252 86 C264 98 267 120 266 146 L263 212"
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.26"
          />
          <rect x="192" y="102" width="13" height="108" rx="6.5" fill={accent} opacity="0.9" />
          <circle cx="192" cy="228" r="4" fill={ink} opacity="0.6" />
        </>
      );

    case "controller":
      return (
        <>
          <ellipse cx="200" cy="240" rx="124" ry="10" fill={ink} opacity="0.13" />
          <path
            d="M134 100 H266 C316 100 338 146 320 196 C308 230 272 238 250 208 L240 190 H160 L150 208 C128 238 92 230 80 196 C62 146 84 100 134 100 Z"
            fill={ink}
          />
          <rect x="110" y="141" width="48" height="14" rx="7" fill={pale} />
          <rect x="127" y="124" width="14" height="48" rx="7" fill={pale} />
          <circle cx="262" cy="134" r="8.5" fill={accent} />
          <circle cx="287" cy="151" r="8.5" fill={accent} />
          <circle cx="255" cy="168" r="8.5" fill={pale} opacity="0.85" />
          <circle cx="279" cy="185" r="8.5" fill={accent} />
          <rect x="182" y="152" width="16" height="8" rx="4" fill={pale} opacity="0.45" />
          <rect x="228" y="152" width="16" height="8" rx="4" fill={pale} opacity="0.45" />
          <circle cx="198" cy="186" r="17" fill={pale} opacity="0.14" />
          <circle cx="232" cy="186" r="17" fill={pale} opacity="0.14" />
        </>
      );

    case "switch":
      return (
        <>
          <ellipse cx="200" cy="246" rx="110" ry="10" fill={ink} opacity="0.13" />
          <rect x="134" y="68" width="132" height="164" rx="14" fill={ink} />
          <rect x="148" y="82" width="104" height="136" rx="6" fill={pale} opacity="0.94" />
          <path d="M190 126 L218 150 L190 174 Z" fill={ink} opacity="0.32" />
          <rect x="92" y="66" width="44" height="166" rx="21" fill={accent} />
          <rect x="264" y="66" width="44" height="166" rx="21" fill={accent} />
          <circle cx="114" cy="114" r="12" fill={ink} />
          <circle cx="114" cy="178" r="8" fill={ink} opacity="0.55" />
          <circle cx="286" cy="150" r="12" fill={ink} />
          <circle cx="286" cy="104" r="4.5" fill={ink} />
          <circle cx="286" cy="196" r="4.5" fill={ink} />
          <rect x="106" y="76" width="12" height="8" rx="4" fill={pale} opacity="0.6" />
        </>
      );

    case "desk":
      return (
        <>
          <ellipse cx="200" cy="256" rx="128" ry="9" fill={ink} opacity="0.12" />
          <rect x="52" y="118" width="296" height="22" rx="9" fill={ink} />
          <rect x="90" y="140" width="18" height="104" rx="6" fill={ink} />
          <rect x="292" y="140" width="18" height="104" rx="6" fill={ink} />
          <rect x="70" y="238" width="58" height="12" rx="6" fill={ink} />
          <rect x="272" y="238" width="58" height="12" rx="6" fill={ink} />
          <rect x="240" y="160" width="50" height="17" rx="6" fill={accent} />
          <circle cx="251" cy="168.5" r="3.5" fill={pale} />
          <line x1="262" y1="168.5" x2="280" y2="168.5" stroke={pale} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <rect x="108" y="82" width="38" height="36" rx="7" fill={accent} />
          <path d="M146 92 C162 92 162 112 146 112" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
          <path d="M118 70 C112 62 124 58 118 48" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" opacity="0.35" />
          <path d="M136 72 C130 64 142 60 136 50" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" opacity="0.35" />
        </>
      );

    case "chair":
      return (
        <>
          <ellipse cx="204" cy="260" rx="88" ry="9" fill={ink} opacity="0.12" />
          <rect x="128" y="114" width="18" height="62" rx="9" fill={accent} />
          <rect x="266" y="114" width="18" height="62" rx="9" fill={accent} />
          <rect x="158" y="46" width="94" height="114" rx="28" fill={ink} />
          <rect x="177" y="62" width="56" height="76" rx="18" fill={pale} opacity="0.15" />
          <rect x="138" y="150" width="136" height="30" rx="15" fill={ink} />
          <rect x="196" y="180" width="20" height="48" rx="8" fill={ink} />
          <g stroke={ink} strokeWidth="9" strokeLinecap="round">
            <path d="M206 226 L150 256" />
            <path d="M206 226 L178 258" />
            <path d="M206 226 L234 258" />
            <path d="M206 226 L262 254" />
            <path d="M206 226 L206 258" />
          </g>
          <circle cx="150" cy="258" r="6" fill={accent} />
          <circle cx="262" cy="256" r="6" fill={accent} />
        </>
      );

    case "monitor":
      return (
        <>
          <ellipse cx="200" cy="260" rx="104" ry="8" fill={ink} opacity="0.12" />
          <rect x="86" y="58" width="228" height="148" rx="16" fill={ink} />
          <rect x="102" y="74" width="196" height="116" rx="8" fill={pale} opacity="0.94" />
          <circle cx="118" cy="90" r="4" fill={accent} />
          <circle cx="132" cy="90" r="4" fill={ink} opacity="0.2" />
          <circle cx="146" cy="90" r="4" fill={ink} opacity="0.2" />
          <rect x="128" y="140" width="22" height="34" rx="5" fill={accent} />
          <rect x="160" y="122" width="22" height="52" rx="5" fill={ink} opacity="0.22" />
          <rect x="192" y="102" width="22" height="72" rx="5" fill={accent} opacity="0.75" />
          <rect x="224" y="132" width="22" height="42" rx="5" fill={ink} opacity="0.22" />
          <rect x="190" y="206" width="20" height="34" rx="6" fill={ink} />
          <rect x="142" y="238" width="116" height="14" rx="7" fill={ink} />
        </>
      );

    case "laptop":
      return (
        <>
          <ellipse cx="200" cy="246" rx="124" ry="10" fill={ink} opacity="0.12" />
          <rect x="118" y="62" width="164" height="122" rx="12" fill={ink} />
          <rect x="130" y="74" width="140" height="98" rx="6" fill={pale} opacity="0.94" />
          <rect x="146" y="92" width="52" height="10" rx="5" fill={accent} />
          <rect x="146" y="114" width="104" height="6" rx="3" fill={ink} opacity="0.25" />
          <rect x="146" y="128" width="78" height="6" rx="3" fill={ink} opacity="0.2" />
          <rect x="146" y="142" width="92" height="6" rx="3" fill={ink} opacity="0.2" />
          <path
            d="M88 184 H312 L336 224 C338 230 334 236 326 236 H74 C66 236 62 230 64 224 Z"
            fill={ink}
          />
          <rect x="178" y="212" width="44" height="8" rx="4" fill={pale} opacity="0.26" />
        </>
      );

    case "tablet":
      return (
        <>
          <ellipse cx="200" cy="252" rx="98" ry="9" fill={ink} opacity="0.12" />
          <rect x="118" y="58" width="146" height="184" rx="21" fill={ink} />
          <rect x="130" y="70" width="122" height="160" rx="10" fill={pale} opacity="0.94" />
          <circle cx="166" cy="110" r="15" fill={accent} />
          <rect x="150" y="142" width="84" height="9" rx="4.5" fill={ink} opacity="0.24" />
          <rect x="150" y="158" width="58" height="8" rx="4" fill={ink} opacity="0.18" />
          <rect x="150" y="184" width="84" height="28" rx="8" fill={ink} opacity="0.1" />
          <g transform="translate(288 44) rotate(22)">
            <rect x="0" y="0" width="17" height="18" rx="6" fill={ink} opacity="0.55" />
            <rect x="0" y="14" width="17" height="122" rx="6" fill={accent} />
            <path d="M0 132 H17 L8.5 154 Z" fill={ink} />
            <path d="M5 146 H12 L8.5 154 Z" fill={pale} />
          </g>
        </>
      );

    case "phone":
      return (
        <>
          <ellipse cx="200" cy="256" rx="70" ry="9" fill={ink} opacity="0.12" />
          <rect x="148" y="44" width="104" height="204" rx="27" fill={ink} />
          <rect x="157" y="53" width="86" height="186" rx="19" fill={pale} opacity="0.95" />
          <rect x="184" y="59" width="32" height="9" rx="4.5" fill={ink} />
          <circle cx="222" cy="112" r="29" fill={accent} opacity="0.86" />
          <circle cx="174" cy="214" r="38" fill={ink} opacity="0.14" />
          <rect x="172" y="148" width="58" height="10" rx="5" fill={ink} opacity="0.34" />
          <rect x="181" y="168" width="40" height="8" rx="4" fill={ink} opacity="0.22" />
        </>
      );

    case "guitar":
      return (
        <>
          <ellipse cx="200" cy="258" rx="118" ry="9" fill={ink} opacity="0.12" />
          <g transform="rotate(-24 205 180)">
            <path
              d="M188 128 C174 110 154 94 148 82 C142 70 152 62 162 68 L194 110 Z"
              fill={ink}
            />
            <rect x="193" y="26" width="24" height="118" rx="6" fill={ink} />
            <rect x="243" y="22" width="30" height="20" rx="7" fill={accent} />
            <rect x="255" y="20" width="6" height="24" rx="3" fill={pale} opacity="0.5" />
            <circle cx="252" cy="16" r="5" fill={pale} />
            <circle cx="264" cy="16" r="5" fill={pale} />
            <circle cx="258" cy="46" r="5" fill={pale} />
            <circle cx="249" cy="62" r="5" fill={pale} />
            <circle cx="266" cy="76" r="5" fill={pale} />
            <path
              d="M186 136 C148 130 126 156 138 184 C148 206 128 226 146 248 C166 272 234 272 254 248 C272 226 252 206 262 184 C274 156 252 130 214 136 Z"
              fill={ink}
            />
            <path
              d="M196 152 C172 150 156 166 164 184 C172 198 158 214 172 230 C186 244 214 244 228 230 C242 214 228 198 236 184 C244 166 228 150 204 152 Z"
              fill={pale}
              opacity="0.16"
            />
            <rect x="178" y="176" width="44" height="30" rx="7" fill={pale} />
            <rect x="186" y="181" width="10" height="20" rx="4" fill={ink} />
            <rect x="204" y="181" width="10" height="20" rx="4" fill={ink} />
            <circle cx="192" cy="224" r="5" fill={pale} opacity="0.7" />
            <circle cx="212" cy="224" r="5" fill={pale} opacity="0.7" />
            <path d="M198 54 H212 M198 70 H212 M198 86 H212 M198 102 H212" stroke={pale} strokeWidth="3" strokeLinecap="round" opacity="0.55" />
            <path d="M201 26 L205 16 M209 26 L209 16" stroke={pale} strokeWidth="2.5" opacity="0.6" />
          </g>
          <circle cx="88" cy="226" r="9" fill={accent} opacity="0.85" />
          <path d="M74 226 C60 216 60 236 74 226" fill="none" stroke={accent} strokeWidth="4" />
        </>
      );

    default:
      return null;
  }
}

export default function ProductArt({ art, tone, className = "" }: ProductArtProps) {
  return (
    <div className={`product-art art-tone-${tone} ${className}`.trim()} aria-hidden="true">
      <span className="art-orb art-orb-one" />
      <span className="art-orb art-orb-two" />
      <span className="art-grain" />
      <svg viewBox="0 0 400 300" className="art-svg" role="presentation" focusable="false">
        <ArtShape art={art} />
      </svg>
    </div>
  );
}
